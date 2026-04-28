import { haversineDistanceMeters } from "@/lib/geo";
import { getCategoryLabel } from "@/lib/place-categories";
import { readCache, writeCache } from "@/lib/runtime-cache";
import type { PlaceDetail, SearchInput, SearchResponse } from "@/types/places";

const NOMINATIM_BASE = "https://nominatim.openstreetmap.org";
const PLACE_CACHE_TTL_MS = 5 * 60_000;
const DEFAULT_CITY_CONTEXT = "San Juan, San Juan, Argentina";
const DEFAULT_COUNTRY_CODE = "ar";
const GRAN_SAN_JUAN_AREAS = [
  "capital",
  "rawson",
  "rivadavia",
  "santa lucia",
  "santa lucía",
  "chimbas",
  "pocito",
  "desamparados",
  "concepcion",
  "concepción",
  "trinidad",
  "villa krause",
] as const;
const PRIMARY_ZONE_ALIASES = {
  capital: ["capital", "san juan capital", "trinidad", "concepcion", "concepción"],
  rawson: ["rawson", "villa krause"],
  rivadavia: ["rivadavia", "desamparados", "la bebida", "marquesado"],
  "santa lucia": ["santa lucia", "santa lucía"],
  chimbas: ["chimbas"],
  pocito: ["pocito"],
} as const;
const SAN_JUAN_CITY_CENTER = {
  lat: -31.5375,
  lng: -68.5364,
};

type NominatimResult = {
  osm_id: number;
  osm_type: "node" | "way" | "relation";
  lat: string;
  lon: string;
  display_name: string;
  name?: string;
  address?: Record<string, string>;
  extratags?: Record<string, string>;
  type?: string;
  category?: string;
};

function normalizeText(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function includesNormalized(haystack: string | undefined, needle: string) {
  return haystack ? normalizeText(haystack).includes(normalizeText(needle)) : false;
}

function extractAdministrativeTexts(place: NominatimResult) {
  return [
    place.address?.state,
    place.address?.city,
    place.address?.town,
    place.address?.village,
    place.address?.county,
    place.address?.municipality,
    place.address?.suburb,
    place.address?.neighbourhood,
  ].filter(Boolean) as string[];
}

function matchesAnyArea(place: NominatimResult, areas: readonly string[]) {
  const texts = extractAdministrativeTexts(place);
  return areas.some((area) => texts.some((text) => includesNormalized(text, area)));
}

function getZoneLabel(place: NominatimResult) {
  for (const [zone, aliases] of Object.entries(PRIMARY_ZONE_ALIASES)) {
    if (matchesAnyArea(place, aliases)) {
      return zone === "santa lucia" ? "Santa Lucia" : zone[0].toUpperCase() + zone.slice(1);
    }
  }

  const city =
    place.address?.city ??
    place.address?.town ??
    place.address?.village ??
    place.address?.county;

  return city ?? (isSanJuanResult(place) ? "San Juan" : undefined);
}

function getPreferredZone(locationText?: string) {
  if (!locationText) {
    return undefined;
  }

  const normalized = normalizeText(locationText);

  for (const [zone, aliases] of Object.entries(PRIMARY_ZONE_ALIASES)) {
    if (aliases.some((alias) => normalized.includes(normalizeText(alias)))) {
      return zone;
    }
  }

  return undefined;
}

function withSanJuanContext(locationText?: string) {
  if (!locationText?.trim()) {
    return DEFAULT_CITY_CONTEXT;
  }

  const normalized = normalizeText(locationText);
  const isOnlySanJuan = normalized === "san juan";
  const hasSanJuan = normalized.includes("san juan");
  const hasArgentina = normalized.includes("argentina");

  if (isOnlySanJuan) {
    return DEFAULT_CITY_CONTEXT;
  }

  if (hasSanJuan && hasArgentina) {
    return locationText.trim();
  }

  if (hasSanJuan) {
    return `${locationText.trim()}, San Juan, Argentina`;
  }

  return `${locationText.trim()}, ${DEFAULT_CITY_CONTEXT}`;
}

function getMapsUrl(lat: number, lng: number) {
  return `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=18/${lat}/${lng}`;
}

async function osmFetchJson<T>(url: string, init?: RequestInit) {
  const response = await fetch(url, {
    ...init,
    headers: {
      Accept: "application/json",
      "User-Agent": "maps-nearby-app/0.1",
      ...(init?.headers ?? {}),
    },
  });

  if (!response.ok) {
    const message = await response.text();
    throw new Error(message || `La consulta OSM devolvio ${response.status}.`);
  }

  return (await response.json()) as T;
}

async function geocodeLocation(locationText: string) {
  const params = new URLSearchParams({
    q: withSanJuanContext(locationText),
    format: "jsonv2",
    limit: "1",
    addressdetails: "1",
    extratags: "1",
    "accept-language": "es",
    countrycodes: DEFAULT_COUNTRY_CODE,
  });

  const results = await osmFetchJson<NominatimResult[]>(
    `${NOMINATIM_BASE}/search?${params.toString()}`,
  );

  const first = results[0];

  if (!first) {
    throw new Error("No pudimos ubicar esa zona manual en OpenStreetMap.");
  }

  return {
    lat: Number(first.lat),
    lng: Number(first.lon),
    label: first.display_name,
  };
}

function buildAddressFromParts(parts?: Record<string, string>) {
  if (!parts) {
    return "Direccion no disponible";
  }

  const street = [parts.road, parts.house_number].filter(Boolean).join(" ");
  const locality = [
    parts.suburb,
    parts.city ?? parts.town ?? parts.village,
    parts.state,
    parts.country,
  ]
    .filter(Boolean)
    .join(", ");

  const full = [street, locality].filter(Boolean).join(", ");
  return full || "Direccion no disponible";
}

function normalizeNominatimResult(
  place: NominatimResult,
  origin?: { lat: number; lng: number },
  category?: string,
) {
  const latitude = Number(place.lat);
  const longitude = Number(place.lon);
  const address = place.display_name || buildAddressFromParts(place.address);
  const distanceMeters =
    origin && latitude && longitude
      ? haversineDistanceMeters(origin.lat, origin.lng, latitude, longitude)
      : undefined;

  const detail: PlaceDetail = {
    placeId: `osm:${place.osm_type}:${place.osm_id}`,
    name: place.name ?? place.address?.amenity ?? place.type ?? "Lugar sin nombre",
    address,
    phone: place.extratags?.phone ?? place.extratags?.contact_phone,
    isOpenNow: undefined,
    distanceMeters,
    latitude,
    longitude,
    mapsUrl: getMapsUrl(latitude, longitude),
    categoryLabel: getCategoryLabel(category),
    zoneLabel: getZoneLabel(place),
    openingHours: place.extratags?.opening_hours ? [place.extratags.opening_hours] : undefined,
    website: place.extratags?.website,
    businessStatus: place.category,
  };

  writeCache(`place:${detail.placeId}`, detail, PLACE_CACHE_TTL_MS);
  return detail;
}

function isSanJuanResult(place: NominatimResult) {
  return (
    includesNormalized(place.display_name, "san juan") ||
    includesNormalized(place.address?.state, "san juan") ||
    includesNormalized(place.address?.city, "san juan") ||
    includesNormalized(place.address?.town, "san juan") ||
    includesNormalized(place.address?.county, "san juan")
  );
}

function isGranSanJuanResult(place: NominatimResult) {
  return matchesAnyArea(place, GRAN_SAN_JUAN_AREAS);
}

function isPreferredZoneResult(place: NominatimResult, preferredZone?: string) {
  if (!preferredZone) {
    return false;
  }

  const aliases = PRIMARY_ZONE_ALIASES[preferredZone as keyof typeof PRIMARY_ZONE_ALIASES];
  return aliases ? matchesAnyArea(place, aliases) : false;
}

function distanceFromSanJuanCenter(place: NominatimResult) {
  const latitude = Number(place.lat);
  const longitude = Number(place.lon);

  if (!latitude || !longitude) {
    return Infinity;
  }

  return haversineDistanceMeters(
    SAN_JUAN_CITY_CENTER.lat,
    SAN_JUAN_CITY_CENTER.lng,
    latitude,
    longitude,
  );
}

function scorePlaceForSanJuan(
  place: NominatimResult,
  origin?: { lat: number; lng: number },
  preferredZone?: string,
) {
  const latitude = Number(place.lat);
  const longitude = Number(place.lon);
  const distanceMeters = origin
    ? haversineDistanceMeters(origin.lat, origin.lng, latitude, longitude)
    : distanceFromSanJuanCenter(place);

  let score = 0;

  if (isGranSanJuanResult(place)) {
    score += 25_000;
  }

  if (isPreferredZoneResult(place, preferredZone)) {
    score += 35_000;
  }

  if (isSanJuanResult(place)) {
    score += 10_000;
  }

  if (place.category === "shop" || place.category === "amenity") {
    score += 500;
  }

  if (place.extratags?.phone || place.extratags?.contact_phone) {
    score += 100;
  }

  if (!isGranSanJuanResult(place) && distanceFromSanJuanCenter(place) > 25_000) {
    score -= 12_000;
  }

  if (distanceFromSanJuanCenter(place) > 60_000) {
    score -= 40_000;
  }

  return score - distanceMeters / 12;
}

function filterAndSortPlaces(
  results: NominatimResult[],
  origin?: { lat: number; lng: number },
  preferSanJuan = false,
  preferredZone?: string,
  strictPreferredZone = false,
) {
  const preferredZoneMatches =
    preferSanJuan && preferredZone
      ? results.filter((place) => isPreferredZoneResult(place, preferredZone))
      : [];
  const granSanJuanMatches = preferSanJuan
    ? results.filter((place) => isGranSanJuanResult(place))
    : [];
  const sanJuanMatches =
    preferredZoneMatches.length === 0 && granSanJuanMatches.length === 0 && preferSanJuan
      ? results.filter((place) => isSanJuanResult(place))
      : [];

  const source =
    strictPreferredZone
      ? preferredZoneMatches
      : preferredZoneMatches.length > 0
      ? preferredZoneMatches
      : granSanJuanMatches.length > 0
      ? granSanJuanMatches
      : sanJuanMatches.length > 0
        ? sanJuanMatches
        : results;

  return source.sort(
    (a, b) =>
      scorePlaceForSanJuan(b, origin, preferredZone) -
      scorePlaceForSanJuan(a, origin, preferredZone),
  );
}

async function searchByText(
  textQuery: string,
  origin?: { lat: number; lng: number },
  category?: string,
  preferredZone?: string,
  strictPreferredZone = false,
) {
  const params = new URLSearchParams({
    q: textQuery,
    format: "jsonv2",
    limit: "12",
    addressdetails: "1",
    extratags: "1",
    namedetails: "0",
    "accept-language": "es",
    countrycodes: DEFAULT_COUNTRY_CODE,
  });

  const results = await osmFetchJson<NominatimResult[]>(
    `${NOMINATIM_BASE}/search?${params.toString()}`,
  );

  const preferSanJuan =
    includesNormalized(textQuery, "san juan") || !includesNormalized(textQuery, "buenos aires");

  return filterAndSortPlaces(
    results,
    origin,
    preferSanJuan,
    preferredZone,
    strictPreferredZone,
  )
    .slice(0, 12)
    .map((place) => normalizeNominatimResult(place, origin, category));
}

async function reverseGeocode(lat: number, lng: number) {
  const params = new URLSearchParams({
    lat: String(lat),
    lon: String(lng),
    format: "jsonv2",
    zoom: "14",
    addressdetails: "1",
    "accept-language": "es",
  });

  const result = await osmFetchJson<NominatimResult>(
    `${NOMINATIM_BASE}/reverse?${params.toString()}`,
  );

  return result.display_name;
}

function buildSearchLabel(query: string, category?: string) {
  return getCategoryLabel(category) ?? query;
}

async function runCategoryOrTextSearch(
  query: string,
  category: string | undefined,
  origin: { lat: number; lng: number } | undefined,
  locationLabel: string | undefined,
  strictPreferredZone = false,
) {
  const searchLabel = buildSearchLabel(query, category);
  const preferredZone = getPreferredZone(locationLabel);
  const finalQuery = locationLabel
    ? `${searchLabel} en ${withSanJuanContext(locationLabel)}`
    : `${searchLabel} en ${DEFAULT_CITY_CONTEXT}`;
  return searchByText(finalQuery, origin, category, preferredZone, strictPreferredZone);
}

export async function searchPlaces(input: SearchInput): Promise<SearchResponse> {
  const strictPreferredZone = (input as SearchInput & { strictZone?: boolean }).strictZone ?? false;
  const origin =
    input.lat !== undefined && input.lng !== undefined
      ? { lat: input.lat, lng: input.lng }
      : undefined;

  if (origin && input.category) {
    const locationLabel = await reverseGeocode(origin.lat, origin.lng);
    const preferredZone = getPreferredZone(locationLabel);
    return {
      mode: "nearby",
      resolvedLocationLabel: "Tu ubicacion actual",
      items: await runCategoryOrTextSearch(
        input.query,
        input.category,
        origin,
        locationLabel,
        strictPreferredZone,
      ),
      appliedStrictZone: strictPreferredZone,
      preferredZone,
    };
  }

  if (!origin && input.locationText && input.category) {
    const geocoded = await geocodeLocation(input.locationText);
    const preferredZone = getPreferredZone(geocoded.label);
    return {
      mode: "manual",
      resolvedLocationLabel: geocoded.label,
      items: await runCategoryOrTextSearch(
        input.query,
        input.category,
        { lat: geocoded.lat, lng: geocoded.lng },
        geocoded.label,
        strictPreferredZone,
      ),
      appliedStrictZone: strictPreferredZone,
      preferredZone,
    };
  }

  const textQuery = origin
    ? `${input.query} en ${DEFAULT_CITY_CONTEXT}`
    : `${input.query} en ${withSanJuanContext(input.locationText)}`;
  const preferredZone = getPreferredZone(input.locationText);

  return {
    mode: origin ? "nearby" : "manual",
    resolvedLocationLabel: origin ? "Tu ubicacion actual" : input.locationText ?? "Zona manual",
    items: await searchByText(
      textQuery,
      origin,
      input.category,
      preferredZone,
      strictPreferredZone,
    ),
    appliedStrictZone: strictPreferredZone,
    preferredZone,
  };
}

export async function getPlaceDetail(placeId: string): Promise<PlaceDetail> {
  const cached = readCache<PlaceDetail>(`place:${placeId}`);

  if (cached) {
    return cached;
  }

  throw new Error("El detalle completo solo esta disponible para lugares obtenidos en esta sesion.");
}
