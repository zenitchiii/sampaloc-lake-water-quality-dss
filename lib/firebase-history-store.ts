import { firebaseRequest } from "./firebase-source.ts";
import type { Coordinates, FirebaseReading } from "./firebase-reading.ts";
import { summarizeEntries, type ForecastLogEntry, type HistoryStore, type PeriodSummary } from "./history-store.ts";
import {
  COLLECTION_INTERVAL_MS, GPS_UNCHANGED_MS, STATION_DWELL_MS, STATION_RADIUS_METERS,
  collectionGapMs, distanceMeters, type GpsStatus, type HistoryEntry, type HistoryPage, type HistoryRange, type Station, type StationFilter, type StationOverview,
} from "./station-history.ts";

export type { ForecastLogEntry };

type ObservedPosition = { coordinates: Coordinates; firstSeenAt: number; hasChanged: boolean };
type Candidate = { center: Coordinates; since: number; stationId: number | null };
type CollectorState = {
  lastPollAt: number | null;
  lastRecord: string | null;
  position: ObservedPosition | null;
  candidate: Candidate | null;
  gpsStatus: GpsStatus | null;
  lastReadingId?: number;
  stations: Record<string, Station>;
};
type Snapshot = {
  capturedAt: number;
  gpsObservedAt: number | null;
  stationId: number | null;
  latitude: number | null;
  longitude: number | null;
  gpsStatus: GpsStatus;
  reading: FirebaseReading;
};

const initialState: CollectorState = {
  lastPollAt: null, lastRecord: null, position: null, candidate: null, gpsStatus: null, stations: {},
};
const PAGE_SIZE = 10;
const RECENT_LIMIT = 160; // 35 min at the 15 s collector cadence, plus headroom
const key = (id: number) => String(id).padStart(19, "0");
const forecastKey = (createdAt: number, horizonMinutes?: number) => {
  const base = String(Math.floor(createdAt / 300_000)).padStart(12, "0");
  return horizonMinutes && horizonMinutes !== 120 ? `${base}-h${horizonMinutes}` : base;
};
export const historyNamespace = (hostname: string) => hostname.replace(/[^a-zA-Z0-9-]/g, "-");

function toEntry(id: number, snapshot: Snapshot, includeLocations: boolean): HistoryEntry {
  const { latitude, longitude, reading, ...rest } = snapshot;
  return {
    ...rest,
    id,
    stationId: includeLocations ? rest.stationId : null,
    gpsObservedAt: includeLocations ? rest.gpsObservedAt : null,
    gpsStatus: includeLocations ? rest.gpsStatus : "missing",
    coordinates: includeLocations && latitude !== null && longitude !== null ? { latitude, longitude } : null,
    reading,
  };
}

export class FirebaseHistoryStore implements HistoryStore {
  private readonly root: string;
  private readonly endpoint: URL;
  private readonly secret: string;
  private readonly impl: typeof fetch;

  constructor(endpoint: URL, secret: string, impl: typeof fetch = fetch, namespace: string = endpoint.hostname) {
    this.endpoint = endpoint;
    this.secret = secret;
    this.impl = impl;
    this.root = `/LSPU_WATER_QUALITY/History/${historyNamespace(namespace)}`;
  }

  private url(child: string, query = ""): URL {
    const url = new URL(`${this.root}/${child}.json`, this.endpoint);
    if (query) url.search = query;
    return url;
  }

  private async request(child: string, method = "GET", body?: unknown, query = ""): Promise<unknown> {
    return firebaseRequest(this.url(child, query), this.secret, method, body, this.impl);
  }

  private async state(): Promise<CollectorState> {
    const value = await this.request("meta");
    const base: CollectorState = { ...initialState, stations: {} };
    if (!value || typeof value !== "object") return base;
    const partial = value as Partial<CollectorState>;
    return { ...base, ...partial, stations: { ...(partial.stations ?? {}) } };
  }

  private stations(state: CollectorState): Station[] {
    return Object.values(state.stations).sort((a, b) => a.id - b.id);
  }

  private inRange(snapshot: Snapshot, range?: HistoryRange) {
    return !range || (snapshot.capturedAt >= range.from && snapshot.capturedAt < range.to);
  }

  private async load(before: number | null, limit: number): Promise<{ id: number; snapshot: Snapshot }[]> {
    const query = new URLSearchParams({ orderBy: '"$key"', limitToLast: String(limit) });
    if (before !== null) {
      if (before <= 0) return [];
      query.set("endAt", `"${key(before - 1)}"`);
    }
    const value = await this.request("snapshots", "GET", undefined, query.toString());
    if (!value || typeof value !== "object") return [];
    return Object.entries(value as Record<string, Snapshot>)
      .map(([name, snapshot]) => ({ id: Number(name), snapshot }))
      .sort((a, b) => b.id - a.id);
  }

  async recentReadings(since: number, now: number): Promise<{ t: number; reading: FirebaseReading }[]> {
    const rows = await this.load(null, RECENT_LIMIT);
    return rows
      .filter(({ snapshot }) => snapshot.capturedAt >= since && snapshot.capturedAt <= now)
      .reverse()
      .map(({ snapshot }) => ({ t: snapshot.capturedAt, reading: snapshot.reading }));
  }

  async logForecast(entry: ForecastLogEntry): Promise<void> {
    await this.request(`forecast_log/${forecastKey(entry.createdAt, entry.horizonMinutes)}`, "PUT", entry);
  }

  async logForecastIfAbsent(entry: ForecastLogEntry): Promise<boolean> {
    const path = `forecast_log/${forecastKey(entry.createdAt, entry.horizonMinutes)}`;
    const existing = await this.request(path);
    if (existing && typeof existing === "object") return false;
    await this.request(path, "PUT", entry);
    return true;
  }

  async forecastLog(): Promise<ForecastLogEntry[]> {
    const value = await this.request("forecast_log");
    if (!value || typeof value !== "object") return [];
    return Object.values(value as Record<string, ForecastLogEntry>).sort((a, b) => a.createdAt - b.createdAt);
  }

  private matches(id: number, snapshot: Snapshot, filter: StationFilter): boolean {
    if (filter === "all") return true;
    if (filter === "unassigned") return snapshot.stationId === null;
    return snapshot.stationId === filter;
  }

  async capture(reading: FirebaseReading, coordinates: Coordinates | null, now: number) {
    const state = await this.state();
    if (state.lastPollAt !== null && now - state.lastPollAt < COLLECTION_INTERVAL_MS / 2) return;

    let position = state.position;
    let candidate: Candidate | null = null;
    let gpsStatus: GpsStatus = "missing";
    if (coordinates) {
      if (!position || position.coordinates.latitude !== coordinates.latitude ||
          position.coordinates.longitude !== coordinates.longitude) {
        position = { coordinates, firstSeenAt: now, hasChanged: position !== null };
      }
      if (!position.hasChanged || now - position.firstSeenAt >= GPS_UNCHANGED_MS) {
        gpsStatus = "unverified";
      } else {
        const gap = state.lastPollAt !== null && now - state.lastPollAt > collectionGapMs();
        candidate = state.candidate;
        if (!candidate || gap || distanceMeters(candidate.center, coordinates) > STATION_RADIUS_METERS) {
          let nearest: Station | null = null;
          let best = STATION_RADIUS_METERS;
          for (const station of this.stations(state)) {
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
            const id = Math.max(0, ...this.stations(state).map((station) => station.id)) + 1;
            candidate.stationId = id;
            state.stations[String(id)] = { id, ...candidate.center };
            await this.request(`stations/${id}`, "PUT", candidate.center);
          }
        }
      }
    }

    const record = JSON.stringify([coordinates, reading]);
    let lastReadingId = state.lastReadingId ?? Math.max(0, ...(await this.load(null, 1)).map(({ id }) => id));
    if (record !== state.lastRecord) {
      lastReadingId += 1;
      await this.request(`snapshots/${key(lastReadingId)}`, "PUT", {
        capturedAt: now,
        gpsObservedAt: coordinates ? position?.firstSeenAt ?? null : null,
        stationId: gpsStatus === "assigned" ? candidate?.stationId ?? null : null,
        latitude: coordinates?.latitude ?? null,
        longitude: coordinates?.longitude ?? null,
        gpsStatus,
        reading,
      } satisfies Snapshot);
    }
    await this.request("meta", "PATCH", {
      lastPollAt: now,
      lastRecord: record,
      position,
      candidate,
      gpsStatus,
      lastReadingId,
      stations: state.stations,
    } satisfies Partial<CollectorState>);
  }

  async overview(now: number, includeLocations = true): Promise<StationOverview> {
    const state = await this.state();
    const status = state.lastPollAt === null ? "waiting"
      : now - state.lastPollAt > collectionGapMs() ? "interrupted" : "collecting";
    return {
      stations: includeLocations ? this.stations(state) : [],
      collection: {
        status,
        lastPollAt: state.lastPollAt,
        gpsStatus: includeLocations && status === "collecting" ? state.gpsStatus : null,
        stationId: includeLocations && status === "collecting" && state.gpsStatus === "assigned" ? state.candidate?.stationId ?? null : null,
        coordinates: includeLocations ? state.position?.coordinates ?? null : null,
        gpsObservedAt: includeLocations ? state.position?.firstSeenAt ?? null : null,
      },
    };
  }

  async history(filter: StationFilter, before: number | null, now: number, includeLocations = true, range?: HistoryRange): Promise<HistoryPage> {
    const found: HistoryEntry[] = [];
    let cursor = before;
    while (found.length <= PAGE_SIZE) {
      const rows = await this.load(cursor, 50);
      if (!rows.length) break;
      for (const { id, snapshot } of rows) {
        if (this.inRange(snapshot, range) && this.matches(id, snapshot, filter)) found.push(toEntry(id, snapshot, includeLocations));
        if (found.length > PAGE_SIZE) break;
      }
      cursor = rows.at(-1)!.id;
    }
    const entries = found.slice(0, PAGE_SIZE);
    return {
      ...await this.overview(now, includeLocations),
      entries,
      nextCursor: found.length > PAGE_SIZE ? entries[PAGE_SIZE - 1].id : null,
    };
  }

  async periodSummary(filter: StationFilter, range?: HistoryRange): Promise<PeriodSummary> {
    const entries: HistoryEntry[] = [];
    for await (const entry of this.readingsForExport(filter, false, range)) {
      entries.push(entry);
    }
    return summarizeEntries(entries);
  }

  async *readingsForExport(filter: StationFilter, includeLocations: boolean, range?: HistoryRange): AsyncIterableIterator<HistoryEntry> {
    let cursor: number | null = null;
    while (true) {
      const rows = await this.load(cursor, 500);
      if (!rows.length) return;
      for (const { id, snapshot } of rows) {
        if (this.inRange(snapshot, range) && this.matches(id, snapshot, filter)) yield toEntry(id, snapshot, includeLocations);
      }
      cursor = rows.at(-1)!.id;
    }
  }
}
