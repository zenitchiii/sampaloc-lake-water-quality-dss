import type { Coordinates, FirebaseReading } from "./firebase-reading.ts";
import type { PeriodSummary } from "./history-store.ts";

export const COLLECTION_INTERVAL_MS = 15_000;
export const MAX_COLLECTION_GAP_MS = 45_000;
export const CRON_COLLECTION_GAP_MS = 150_000;
export const STATION_DWELL_MS = 120_000;
export const GPS_UNCHANGED_MS = 300_000;
export const STATION_RADIUS_METERS = 30;

export function collectionGapMs(env: NodeJS.ProcessEnv = process.env): number {
  return env.VERCEL === "1" || env.COLLECTOR_CRON_MODE === "1" ? CRON_COLLECTION_GAP_MS : MAX_COLLECTION_GAP_MS;
}

export const CAPTURE_UNITS = { do: " mg/L", ph: "", temp: " °C", tur: " NTU", tds: " µS/cm" };

export type GpsStatus = "missing" | "unverified" | "settling" | "assigned";
export type Station = Coordinates & { id: number };
export type HistoryEntry = {
  id: number;
  capturedAt: number;
  gpsObservedAt: number | null;
  stationId: number | null;
  coordinates: Coordinates | null;
  gpsStatus: GpsStatus;
  reading: FirebaseReading;
};
export type StationFilter = "all" | "unassigned" | number;
export type HistoryRange = { from: number; to: number };

export function parseHistoryRange(params: URLSearchParams): { range?: HistoryRange; invalid: boolean } {
  if (!params.has("from") && !params.has("to")) return { invalid: false };
  if (!params.has("from") || !params.has("to")) return { invalid: true };
  const from = Number(params.get("from")), to = Number(params.get("to"));
  if (!Number.isFinite(from) || !Number.isFinite(to) || from >= to) return { invalid: true };
  return { invalid: false, range: { from, to } };
}

export function positiveId(value: string): number | null {
  const id = Number(value);
  return /^\d+$/.test(value) && Number.isSafeInteger(id) && id > 0 ? id : null;
}

export function parseStationFilter(value: string | null): StationFilter | null {
  if (value === null || value === "all") return "all";
  return value === "unassigned" ? value : positiveId(value);
}
export type StationOverview = {
  stations: Station[];
  collection: {
    status: "waiting" | "collecting" | "interrupted";
    lastPollAt: number | null;
    gpsStatus: GpsStatus | null;
    stationId: number | null;
    coordinates: Coordinates | null;
    gpsObservedAt: number | null;
  };
};
export type HistoryPage = StationOverview & {
  entries: HistoryEntry[];
  nextCursor: number | null;
  periodSummary?: PeriodSummary;
};
export type HistoryResponse = HistoryPage;

export function distanceMeters(a: Coordinates, b: Coordinates) {
  const radians = Math.PI / 180;
  const lat = (b.latitude - a.latitude) * radians;
  const lon = (b.longitude - a.longitude) * radians;
  const sin = Math.sin(lat / 2) ** 2
    + Math.cos(a.latitude * radians) * Math.cos(b.latitude * radians) * Math.sin(lon / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(Math.min(1, sin)));
}

export function stationLabel(id: number | null) {
  return id === null ? "Unassigned" : "Station " + id;
}
