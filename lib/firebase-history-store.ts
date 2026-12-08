import { firebaseRequest } from "./firebase-source.ts";
import type { Coordinates, FirebaseReading } from "./firebase-reading.ts";
import {
  advanceCollectorState,
  buildStationOverview,
  createInitialCollectorState,
  forecastBucketKey,
  historyNamespace,
  maskHistoryEntry,
  summarizeEntries,
  type CollectorState,
  type ForecastLogEntry,
  type HistoryStore,
  type PeriodSummary,
} from "./history-store.ts";
import type { GpsStatus, HistoryEntry, HistoryPage, HistoryRange, StationFilter, StationOverview } from "./station-history.ts";

export { historyNamespace };
export type { ForecastLogEntry };

type Snapshot = {
  capturedAt: number;
  gpsObservedAt: number | null;
  stationId: number | null;
  latitude: number | null;
  longitude: number | null;
  gpsStatus: GpsStatus;
  reading: FirebaseReading;
};

const PAGE_SIZE = 10;
const RECENT_LIMIT = 160; // 35 min at the 15 s collector cadence, plus headroom
const key = (id: number) => String(id).padStart(19, "0");

function toEntry(id: number, snapshot: Snapshot, includeLocations: boolean): HistoryEntry {
  return maskHistoryEntry({ id, ...snapshot }, includeLocations);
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
    const base = createInitialCollectorState();
    if (!value || typeof value !== "object") return base;
    const partial = value as Partial<CollectorState>;
    return { ...base, ...partial, stations: { ...(partial.stations ?? {}) } };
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
    await this.request(`forecast_log/${forecastBucketKey(entry.createdAt, entry.horizonMinutes)}`, "PUT", entry);
  }

  async logForecastIfAbsent(entry: ForecastLogEntry): Promise<boolean> {
    const path = `forecast_log/${forecastBucketKey(entry.createdAt, entry.horizonMinutes)}`;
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
    const transition = advanceCollectorState(state, reading, coordinates, now);
    if (transition.skipped) return;

    const { nextState, changed, newStation, assignedStationId, gpsStatus, gpsObservedAt } = transition;
    if (newStation) {
      await this.request(`stations/${newStation.id}`, "PUT", {
        latitude: newStation.latitude,
        longitude: newStation.longitude,
      });
    }

    let lastReadingId = state.lastReadingId ?? Math.max(0, ...(await this.load(null, 1)).map(({ id }) => id));
    if (changed) {
      lastReadingId += 1;
      await this.request(`snapshots/${key(lastReadingId)}`, "PUT", {
        capturedAt: now,
        gpsObservedAt,
        stationId: assignedStationId,
        latitude: coordinates?.latitude ?? null,
        longitude: coordinates?.longitude ?? null,
        gpsStatus,
        reading,
      } satisfies Snapshot);
    }
    await this.request("meta", "PATCH", {
      lastPollAt: nextState.lastPollAt,
      lastRecord: nextState.lastRecord,
      position: nextState.position,
      candidate: nextState.candidate,
      gpsStatus: nextState.gpsStatus,
      lastReadingId,
      stations: nextState.stations,
    } satisfies Partial<CollectorState>);
  }

  async overview(now: number, includeLocations = true): Promise<StationOverview> {
    return buildStationOverview(await this.state(), now, includeLocations);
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
