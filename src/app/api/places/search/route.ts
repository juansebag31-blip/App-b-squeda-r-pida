import { searchPlaces } from "@/lib/google-places";
import { checkRateLimit } from "@/lib/rate-limit";
import { readCache, writeCache } from "@/lib/runtime-cache";
import type { SearchInput, SearchResponse } from "@/types/places";
import { NextResponse } from "next/server";

const RATE_WINDOW_MS = 60_000;
const RATE_LIMIT = 40;
const CACHE_TTL_MS = 60_000;

function badRequest(message: string) {
  return NextResponse.json({ error: message }, { status: 400 });
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const query = url.searchParams.get("query")?.trim();
  const category = url.searchParams.get("category")?.trim() || undefined;
  const locationText = url.searchParams.get("locationText")?.trim() || undefined;
  const strictZone = url.searchParams.get("strictZone") === "1";
  const latParam = url.searchParams.get("lat");
  const lngParam = url.searchParams.get("lng");

  if (!query && !category) {
    return badRequest("Debes enviar una consulta o una categoria.");
  }

  const lat = latParam ? Number(latParam) : undefined;
  const lng = lngParam ? Number(lngParam) : undefined;

  if ((latParam && Number.isNaN(lat)) || (lngParam && Number.isNaN(lng))) {
    return badRequest("Las coordenadas son invalidas.");
  }

  if ((lat === undefined || lng === undefined) && !locationText) {
    return badRequest("Debes permitir GPS o escribir una ubicacion manual.");
  }

  const clientIp =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    request.headers.get("x-real-ip") ??
    "unknown";
  const rate = checkRateLimit(clientIp, RATE_LIMIT, RATE_WINDOW_MS);

  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Demasiadas consultas. Espera un minuto y vuelve a intentar." },
      { status: 429 },
    );
  }

  const input: SearchInput = {
    query: query || category || "",
    category,
    lat,
    lng,
    locationText,
    strictZone,
  };

  const cacheKey = JSON.stringify(input);
  const cached = readCache<SearchResponse>(cacheKey);

  if (cached) {
    return NextResponse.json(cached);
  }

  try {
    const result = await searchPlaces(input);
    writeCache(cacheKey, result, CACHE_TTL_MS);
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "No pudimos consultar Google Places en este momento.",
      },
      { status: 502 },
    );
  }
}
