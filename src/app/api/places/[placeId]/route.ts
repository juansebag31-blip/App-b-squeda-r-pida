import { getPlaceDetail } from "@/lib/google-places";
import { readCache, writeCache } from "@/lib/runtime-cache";
import { NextResponse } from "next/server";

const CACHE_TTL_MS = 5 * 60_000;

export async function GET(
  _request: Request,
  context: { params: Promise<{ placeId: string }> },
) {
  const { placeId } = await context.params;
  const cacheKey = `place:${placeId}`;
  const cached = readCache(cacheKey);

  if (cached) {
    return NextResponse.json(cached);
  }

  try {
    const detail = await getPlaceDetail(placeId);
    writeCache(cacheKey, detail, CACHE_TTL_MS);
    return NextResponse.json(detail);
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "No pudimos obtener el detalle del lugar.",
      },
      { status: 502 },
    );
  }
}
