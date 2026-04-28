export type SearchInput = {
  query: string;
  category?: string;
  lat?: number;
  lng?: number;
  locationText?: string;
  strictZone?: boolean;
};

export type PlaceSummary = {
  placeId: string;
  name: string;
  address: string;
  phone?: string;
  isOpenNow?: boolean;
  distanceMeters?: number;
  latitude: number;
  longitude: number;
  mapsUrl: string;
  categoryLabel?: string;
  zoneLabel?: string;
};

export type PlaceDetail = PlaceSummary & {
  openingHours?: string[];
  website?: string;
  businessStatus?: string;
};

export type SearchResponse = {
  mode: "nearby" | "manual";
  resolvedLocationLabel: string;
  items: PlaceSummary[];
  appliedStrictZone?: boolean;
  preferredZone?: string;
};
