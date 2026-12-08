import type { Coordinates, FirebaseReading } from "./firebase-reading.ts";
import { PARAMETER_KEYS, type Parameter } from "./mock-data.ts";
import { phtDayString } from "./pht-time.ts";
import {
  COLLECTION_INTERVAL_MS,
  GPS_UNCHANGED_MS,
  STATION_DWELL_MS,
  STATION_RADIUS_METERS,
  collectionGapMs,
  distanceMeters,
  type GpsStatus,
  type HistoryEntry,
  type HistoryPage,
  type HistoryRange,
  type Station,
  type StationFilter,
  type StationOverview,
} from "./station-history.ts";

export { phtDayString };

export type ParameterStats = {
  avg: number | null;
  min: number | null;
  max: number | null;
  count: number;
};

export type DailySummaryRow = {
  day: string;
  snapshots: number;
  avg: Record<Parameter, number | null>;
};

export type PeriodSummary = {
  totalSnapshots: number;
  daysRecorded: number;
  parameters: Record<Parameter, ParameterStats>;
  daily: DailySummaryRow[];
};

export type ForecastLogEntry = {
  createdAt: number;
  targetTime: number;
  forecast: number;
  persistence: number;
  modelVersion: string;
  horizonMinutes?: number;
};

export interface HistoryStore {
  capture(reading: FirebaseReading, coordinates: Coordinates | null, now: number): Promise<void>;
  overview(now: number, includeLocations?: boolean): Promise<StationOverview>;
  history(
    filter: StationFilter,
    before: number | null,
    now: number,
    includeLocations?: boolean,
    range?: HistoryRange,
  ): Promise<HistoryPage>;
  periodSummary(filter: StationFilter, range?: HistoryRange): Promise<PeriodSummary>;
  readingsForExport(
    filter: StationFilter,
    includeLocations: boolean,
    range?: HistoryRange,
  ): AsyncIterableIterator<HistoryEntry>;
  recentReadings(since: number, now: number): Promise<{ t: number; reading: FirebaseReading }[]>;
  logForecast(entry: ForecastLogEntry): Promise<void>;
  logForecastIfAbsent(entry: ForecastLogEntry): Promise<boolean>;
  forecastLog(): Promise<ForecastLogEntry[]>;
}

export type ObservedPosition = { coordinates: Coordinates; firstSeenAt: number; hasChanged: boolean };
export type Candidate = { center: Coordinates; since: number; stationId: number | null };
export type CollectorState = {
  lastPollAt: number | null;
  lastRecord: string | null;
  position: ObservedPosition | null;
  candidate: Candidate | null;
  gpsStatus: GpsStatus | null;
  lastReadingId?: number;
  stations: Record<string, Station>;
};

export function createInitialCollectorState(): CollectorState {
  return { lastPollAt: null, lastRecord: null, position: null, candidate: null, gpsStatus: null, stations: {} };
}

export function historyNamespace(hostname: string): string {
  return hostname.replace(/[^a-zA-Z0-9-]/g, "-");
}

export function forecastBucketKey(createdAt: number, horizonMinutes?: number): string {
  const base = String(Math.floor(createdAt / 300_000)).padStart(12, "0");
  return horizonMinutes && horizonMinutes !== 120 ? `${base}-h${horizonMinutes}` : base;
}

export function sortedStations(state: CollectorState): Station[] {
  return Object.values(state.stations).sort((a, b) => a.id - b.id);
}

export type CollectorTransition =
  | { skipped: true }
  | {
      skipped: false;
      nextState: CollectorState;
      changed: boolean;
      newStation: Station | null;
      assignedStationId: number | null;
      gpsStatus: GpsStatus;
      gpsObservedAt: number | null;
    };

export function advanceCollectorState(
  state: CollectorState,
  reading: FirebaseReading,
  coordinates: Coordinates | null,
  now: number,
): CollectorTransition {
  if (state.lastPollAt !== null && now - state.lastPollAt < COLLECTION_INTERVAL_MS / 2) {
    return { skipped: true };
  }

  let position = state.position;
  let candidate: Candidate | null = null;
  let gpsStatus: GpsStatus = "missing";
  let newStation: Station | null = null;
  const stations = { ...state.stations };

  if (coordinates) {
    if (
      !position ||
      position.coordinates.latitude !== coordinates.latitude ||
      position.coordinates.longitude !== coordinates.longitude
    ) {
      position = { coordinates, firstSeenAt: now, hasChanged: position !== null };
    }
    if (!position.hasChanged || now - position.firstSeenAt >= GPS_UNCHANGED_MS) {
      gpsStatus = "unverified";
    } else {
      const gap = state.lastPollAt !== null && now - state.lastPollAt > collectionGapMs();
      candidate = state.candidate ? { ...state.candidate } : null;
      if (!candidate || gap || distanceMeters(candidate.center, coordinates) > STATION_RADIUS_METERS) {
        let nearest: Station | null = null;
        let best = STATION_RADIUS_METERS;
        for (const station of sortedStations({ ...state, stations })) {
          const distance = distanceMeters(station, coordinates);
          if (distance <= STATION_RADIUS_METERS && (nearest === null || distance < best)) {
            nearest = station;
            best = distance;
          }
        }
        candidate = { center: nearest ?? coordinates, since: now, stationId: nearest?.id ?? null };
      }
      gpsStatus = "settling";
      if (now - candidate.since >= STATION_DWELL_MS) {
        gpsStatus = "assigned";
        if (candidate.stationId === null) {
          const id = Math.max(0, ...sortedStations({ ...state, stations }).map((s) => s.id)) + 1;
          candidate.stationId = id;
          newStation = { id, ...candidate.center };
          stations[String(id)] = newStation;
        }
      }
    }
  }

  const record = JSON.stringify([coordinates, reading]);
  const assignedStationId = gpsStatus === "assigned" ? candidate?.stationId ?? null : null;
  const nextState: CollectorState = {
    ...state,
    lastPollAt: now,
    lastRecord: record,
    position,
    candidate,
    gpsStatus,
    stations,
  };

  return {
    skipped: false,
    nextState,
    changed: record !== state.lastRecord,
    newStation,
    assignedStationId,
    gpsStatus,
    gpsObservedAt: coordinates ? position?.firstSeenAt ?? null : null,
  };
}

export function buildStationOverview(
  state: CollectorState,
  now: number,
  includeLocations: boolean,
): StationOverview {
  const status =
    state.lastPollAt === null
      ? "waiting"
      : now - state.lastPollAt > collectionGapMs()
        ? "interrupted"
        : "collecting";
  return {
    stations: includeLocations ? sortedStations(state) : [],
    collection: {
      status,
      lastPollAt: state.lastPollAt,
      gpsStatus: includeLocations && status === "collecting" ? state.gpsStatus : null,
      stationId:
        includeLocations && status === "collecting" && state.gpsStatus === "assigned"
          ? state.candidate?.stationId ?? null
          : null,
      coordinates: includeLocations ? state.position?.coordinates ?? null : null,
      gpsObservedAt: includeLocations ? state.position?.firstSeenAt ?? null : null,
    },
  };
}

export function maskHistoryEntry(
  raw: {
    id: number;
    capturedAt: number;
    stationId: number | null;
    gpsObservedAt: number | null;
    gpsStatus: GpsStatus;
    latitude: number | null;
    longitude: number | null;
    reading: FirebaseReading;
  },
  includeLocations: boolean,
): HistoryEntry {
  return {
    id: raw.id,
    capturedAt: raw.capturedAt,
    stationId: includeLocations ? raw.stationId : null,
    gpsObservedAt: includeLocations ? raw.gpsObservedAt : null,
    gpsStatus: includeLocations ? raw.gpsStatus : "missing",
    coordinates:
      includeLocations && raw.latitude !== null && raw.longitude !== null
        ? { latitude: raw.latitude, longitude: raw.longitude }
        : null,
    reading: raw.reading,
  };
}

type Acc = { sum: number; count: number; min: number | null; max: number | null };

function emptyAcc(): Record<Parameter, Acc> {
  return {
    do: { sum: 0, count: 0, min: null, max: null },
    temp: { sum: 0, count: 0, min: null, max: null },
    ph: { sum: 0, count: 0, min: null, max: null },
    tur: { sum: 0, count: 0, min: null, max: null },
    tds: { sum: 0, count: 0, min: null, max: null },
  };
}

function addReading(acc: Record<Parameter, Acc>, reading: FirebaseReading) {
  for (const key of PARAMETER_KEYS) {
    const value = reading[key];
    if (value === null || !Number.isFinite(value)) continue;
    const target = acc[key];
    target.sum += value;
    target.count += 1;
    target.min = target.min === null ? value : Math.min(target.min, value);
    target.max = target.max === null ? value : Math.max(target.max, value);
  }
}

export function summarizeEntries(entries: Iterable<{ capturedAt: number; reading: FirebaseReading }>): PeriodSummary {
  const overall = emptyAcc();
  const byDay = new Map<string, { snapshots: number; acc: Record<Parameter, Acc> }>();
  let totalSnapshots = 0;

  for (const entry of entries) {
    totalSnapshots += 1;
    addReading(overall, entry.reading);
    const day = phtDayString(entry.capturedAt);
    let bucket = byDay.get(day);
    if (!bucket) {
      bucket = { snapshots: 0, acc: emptyAcc() };
      byDay.set(day, bucket);
    }
    bucket.snapshots += 1;
    addReading(bucket.acc, entry.reading);
  }

  const parameters = {} as Record<Parameter, ParameterStats>;
  for (const key of PARAMETER_KEYS) {
    const a = overall[key];
    parameters[key] = {
      avg: a.count > 0 ? a.sum / a.count : null,
      min: a.min,
      max: a.max,
      count: a.count,
    };
  }

  const daily: DailySummaryRow[] = [...byDay.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([day, bucket]) => {
      const avg = {} as Record<Parameter, number | null>;
      for (const key of PARAMETER_KEYS) {
        const a = bucket.acc[key];
        avg[key] = a.count > 0 ? a.sum / a.count : null;
      }
      return { day, snapshots: bucket.snapshots, avg };
    });

  return {
    totalSnapshots,
    daysRecorded: daily.length,
    parameters,
    daily,
  };
}
