import { parseCoordinates, type Coordinates } from "./firebase-reading.ts";

// A fixed reference point in Sampaloc Lake for testing independently of Firebase.
export const LAKE_TEST_LOCATION: Coordinates = { latitude: 14.079, longitude: 121.33 };

// Fixed deployment site pin on Sampaloc Lake used when live GPS is unavailable.
export const DEPLOYMENT_LOCATION: Coordinates = { latitude: 14.081129, longitude: 121.325610 };

export type MapQuery = { map?: string | string[]; lat?: string | string[]; lon?: string | string[] };
export type MapPreview = { kind: "test" } | { kind: "point"; coordinates: Coordinates } | null;

export function mapPreview(query: MapQuery): MapPreview {
  if (query.map === "test") return { kind: "test" };
  if (query.map !== "point") return null;
  const coordinates = parseCoordinates(query.lat, query.lon);
  return coordinates ? { kind: "point", coordinates } : null;
}

export function formatCoordinates({ latitude, longitude }: Coordinates) {
  return `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
}

export function mapPointLink({ latitude, longitude }: Coordinates) {
  const params = new URLSearchParams({ map: "point", lat: String(latitude), lon: String(longitude) });
  return `/dashboard?${params}`;
}

export function openStreetMapLink({ latitude, longitude }: Coordinates) {
  const params = new URLSearchParams({ mlat: String(latitude), mlon: String(longitude) });
  return `https://www.openstreetmap.org/?${params}#map=16/${latitude}/${longitude}`;
}
