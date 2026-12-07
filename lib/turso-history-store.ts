import { createClient, type Client, type InValue } from "@libsql/client";
import type { Coordinates, FirebaseReading } from "./firebase-reading.ts";
import { historyNamespace } from "./firebase-history-store.ts";
import {
  phtDayString,
  summarizeEntries,
  type DailySummaryRow,
  type ForecastLogEntry,
  type HistoryStore,
  type ParameterStats,
  type PeriodSummary,
} from "./history-store.ts";
import { PARAMETER_KEYS, type Parameter } from "./mock-data.ts";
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

type ObservedPosition = { coordinates: Coordinates; firstSeenAt: number; hasChanged: boolean };
type Candidate = { center: Coordinates; since: number; stationId: number | null };
type CollectorState = {
  lastPollAt: number | null;
  lastRecord: string | null;
  position: ObservedPosition | null;
  candidate: Candidate | null;
  gpsStatus: GpsStatus | null;
  stations: Record<string, Station>;
};

const initialState: CollectorState = {
  lastPollAt: null,
  lastRecord: null,
  position: null,
  candidate: null,
  gpsStatus: null,
  stations: {},
};

const PAGE_SIZE = 10;
const EXPORT_BATCH = 500;
const DAY_MS = 86_400_000;
const PHT_OFFSET_MS = 8 * 3600_000;

function forecastBucketKey(createdAt: number, horizonMinutes?: number): string {
  const base = String(Math.floor(createdAt / 300_000)).padStart(12, "0");
  return horizonMinutes && horizonMinutes !== 120 ? `${base}-h${horizonMinutes}` : base;
}

function isFullPhtDayAligned(range?: HistoryRange): { fromDay: string; toDay: string } | null {
  if (!range) return null;
  if ((range.from + PHT_OFFSET_MS) % DAY_MS !== 0) return null;
  if ((range.to + PHT_OFFSET_MS) % DAY_MS !== 0) return null;
  const fromDay = phtDayString(range.from);
  const toDay = phtDayString(range.to - 1);
  return { fromDay, toDay };
}

function stationKeyOf(filter: StationFilter): string {
  return String(filter);
}

function toNum(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function rowToEntry(row: Record<string, unknown>, includeLocations: boolean): HistoryEntry {
  const lat = toNum(row.latitude);
  const lon = toNum(row.longitude);
  const stationId = toNum(row.station_id);
  const gpsObservedAt = toNum(row.gps_observed_at);
  const gpsStatus = (typeof row.gps_status === "string" ? row.gps_status : "missing") as GpsStatus;
  return {
    id: Number(row.id),
    capturedAt: Number(row.captured_at),
    stationId: includeLocations ? stationId : null,
    gpsObservedAt: includeLocations ? gpsObservedAt : null,
    gpsStatus: includeLocations ? gpsStatus : "missing",
    coordinates: includeLocations && lat !== null && lon !== null ? { latitude: lat, longitude: lon } : null,
    reading: {
      do: toNum(row.do_val),
      temp: toNum(row.temp_val),
      ph: toNum(row.ph_val),
      tur: toNum(row.tur_val),
      tds: toNum(row.tds_val),
    },
  };
}

function stationWhere(filter: StationFilter): { sql: string; args: InValue[] } {
  if (filter === "all") return { sql: "", args: [] };
  if (filter === "unassigned") return { sql: " AND station_id IS NULL", args: [] };
  return { sql: " AND station_id = ?", args: [filter] };
}

function rangeWhere(range?: HistoryRange): { sql: string; args: InValue[] } {
  if (!range) return { sql: "", args: [] };
  return { sql: " AND captured_at >= ? AND captured_at < ?", args: [range.from, range.to] };
}

export class TursoHistoryStore implements HistoryStore {
  private readonly client: Client;
  private readonly ns: string;
  private ready: Promise<void> | null = null;

  constructor(url: string, authToken: string | undefined, namespace: string) {
    this.client = createClient({ url, authToken });
    this.ns = historyNamespace(namespace);
  }

  private async ensureSchema(): Promise<void> {
    if (!this.ready) {
      this.ready = (async () => {
        await this.client.batch(
          [
            `CREATE TABLE IF NOT EXISTS snapshots (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              device_ns TEXT NOT NULL,
              captured_at INTEGER NOT NULL,
              day_pht TEXT NOT NULL,
              gps_observed_at INTEGER,
              station_id INTEGER,
              latitude REAL,
              longitude REAL,
              gps_status TEXT NOT NULL,
              do_val REAL,
              temp_val REAL,
              ph_val REAL,
              tur_val REAL,
              tds_val REAL
            )`,
            `CREATE INDEX IF NOT EXISTS idx_snapshots_ns_time ON snapshots (device_ns, captured_at DESC, id DESC)`,
            `CREATE INDEX IF NOT EXISTS idx_snapshots_ns_day ON snapshots (device_ns, day_pht)`,
            `CREATE TABLE IF NOT EXISTS daily_rollups (
              device_ns TEXT NOT NULL,
              day_pht TEXT NOT NULL,
              station_key TEXT NOT NULL,
              snapshot_count INTEGER NOT NULL DEFAULT 0,
              do_sum REAL NOT NULL DEFAULT 0, do_n INTEGER NOT NULL DEFAULT 0, do_min REAL, do_max REAL,
              temp_sum REAL NOT NULL DEFAULT 0, temp_n INTEGER NOT NULL DEFAULT 0, temp_min REAL, temp_max REAL,
              ph_sum REAL NOT NULL DEFAULT 0, ph_n INTEGER NOT NULL DEFAULT 0, ph_min REAL, ph_max REAL,
              tur_sum REAL NOT NULL DEFAULT 0, tur_n INTEGER NOT NULL DEFAULT 0, tur_min REAL, tur_max REAL,
              tds_sum REAL NOT NULL DEFAULT 0, tds_n INTEGER NOT NULL DEFAULT 0, tds_min REAL, tds_max REAL,
              PRIMARY KEY (device_ns, day_pht, station_key)
            )`,
            `CREATE TABLE IF NOT EXISTS stations (
              device_ns TEXT NOT NULL,
              id INTEGER NOT NULL,
              latitude REAL NOT NULL,
              longitude REAL NOT NULL,
              PRIMARY KEY (device_ns, id)
            )`,
            `CREATE TABLE IF NOT EXISTS collector_meta (
              device_ns TEXT PRIMARY KEY,
              state_json TEXT NOT NULL
            )`,
            `CREATE TABLE IF NOT EXISTS forecast_log (
              device_ns TEXT NOT NULL,
              bucket_key TEXT NOT NULL,
              created_at INTEGER NOT NULL,
              target_time INTEGER NOT NULL,
              forecast REAL NOT NULL,
              persistence REAL NOT NULL,
              model_version TEXT NOT NULL,
              horizon_minutes INTEGER NOT NULL DEFAULT 120,
              PRIMARY KEY (device_ns, bucket_key)
            )`,
          ],
          "write",
        );
      })();
    }
    try {
      await this.ready;
    } catch (error) {
      this.ready = null;
      throw error;
    }
  }

  private async loadState(): Promise<CollectorState> {
    await this.ensureSchema();
    const res = await this.client.execute({
      sql: "SELECT state_json FROM collector_meta WHERE device_ns = ?",
      args: [this.ns],
    });
    const base: CollectorState = { ...initialState, stations: {} };
    if (!res.rows.length) return base;
    try {
      const parsed = JSON.parse(String(res.rows[0].state_json)) as Partial<CollectorState>;
      return { ...base, ...parsed, stations: { ...(parsed.stations ?? {}) } };
    } catch {
      return base;
    }
  }

  private async saveState(state: CollectorState): Promise<void> {
    await this.client.execute({
      sql: `INSERT INTO collector_meta (device_ns, state_json) VALUES (?, ?)
            ON CONFLICT(device_ns) DO UPDATE SET state_json = excluded.state_json`,
      args: [this.ns, JSON.stringify(state)],
    });
  }

  private sortedStations(state: CollectorState): Station[] {
    return Object.values(state.stations).sort((a, b) => a.id - b.id);
  }

  private rollupStatement(dayPht: string, stationKey: string, reading: FirebaseReading) {
    const vals = (key: Parameter) => {
      const v = reading[key];
      const ok = v !== null && Number.isFinite(v);
      return { sum: ok ? v : 0, n: ok ? 1 : 0, mm: ok ? v : null };
    };
    const d = vals("do");
    const t = vals("temp");
    const p = vals("ph");
    const u = vals("tur");
    const s = vals("tds");

    return {
      sql: `INSERT INTO daily_rollups (
              device_ns, day_pht, station_key, snapshot_count,
              do_sum, do_n, do_min, do_max,
              temp_sum, temp_n, temp_min, temp_max,
              ph_sum, ph_n, ph_min, ph_max,
              tur_sum, tur_n, tur_min, tur_max,
              tds_sum, tds_n, tds_min, tds_max
            ) VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(device_ns, day_pht, station_key) DO UPDATE SET
              snapshot_count = snapshot_count + 1,
              do_sum = do_sum + excluded.do_sum,
              do_n = do_n + excluded.do_n,
              do_min = CASE WHEN do_min IS NULL THEN excluded.do_min WHEN excluded.do_min IS NULL THEN do_min ELSE MIN(do_min, excluded.do_min) END,
              do_max = CASE WHEN do_max IS NULL THEN excluded.do_max WHEN excluded.do_max IS NULL THEN do_max ELSE MAX(do_max, excluded.do_max) END,
              temp_sum = temp_sum + excluded.temp_sum,
              temp_n = temp_n + excluded.temp_n,
              temp_min = CASE WHEN temp_min IS NULL THEN excluded.temp_min WHEN excluded.temp_min IS NULL THEN temp_min ELSE MIN(temp_min, excluded.temp_min) END,
              temp_max = CASE WHEN temp_max IS NULL THEN excluded.temp_max WHEN excluded.temp_max IS NULL THEN temp_max ELSE MAX(temp_max, excluded.temp_max) END,
              ph_sum = ph_sum + excluded.ph_sum,
              ph_n = ph_n + excluded.ph_n,
              ph_min = CASE WHEN ph_min IS NULL THEN excluded.ph_min WHEN excluded.ph_min IS NULL THEN ph_min ELSE MIN(ph_min, excluded.ph_min) END,
              ph_max = CASE WHEN ph_max IS NULL THEN excluded.ph_max WHEN excluded.ph_max IS NULL THEN ph_max ELSE MAX(ph_max, excluded.ph_max) END,
              tur_sum = tur_sum + excluded.tur_sum,
              tur_n = tur_n + excluded.tur_n,
              tur_min = CASE WHEN tur_min IS NULL THEN excluded.tur_min WHEN excluded.tur_min IS NULL THEN tur_min ELSE MIN(tur_min, excluded.tur_min) END,
              tur_max = CASE WHEN tur_max IS NULL THEN excluded.tur_max WHEN excluded.tur_max IS NULL THEN tur_max ELSE MAX(tur_max, excluded.tur_max) END,
              tds_sum = tds_sum + excluded.tds_sum,
              tds_n = tds_n + excluded.tds_n,
              tds_min = CASE WHEN tds_min IS NULL THEN excluded.tds_min WHEN excluded.tds_min IS NULL THEN tds_min ELSE MIN(tds_min, excluded.tds_min) END,
              tds_max = CASE WHEN tds_max IS NULL THEN excluded.tds_max WHEN excluded.tds_max IS NULL THEN tds_max ELSE MAX(tds_max, excluded.tds_max) END`,
      args: [
        this.ns, dayPht, stationKey,
        d.sum, d.n, d.mm, d.mm,
        t.sum, t.n, t.mm, t.mm,
        p.sum, p.n, p.mm, p.mm,
        u.sum, u.n, u.mm, u.mm,
        s.sum, s.n, s.mm, s.mm,
      ] as InValue[],
    };
  }

  async capture(reading: FirebaseReading, coordinates: Coordinates | null, now: number): Promise<void> {
    const state = await this.loadState();
    if (state.lastPollAt !== null && now - state.lastPollAt < COLLECTION_INTERVAL_MS / 2) return;

    let position = state.position;
    let candidate: Candidate | null = null;
    let gpsStatus: GpsStatus = "missing";
    let newStation: Station | null = null;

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
        candidate = state.candidate;
        if (!candidate || gap || distanceMeters(candidate.center, coordinates) > STATION_RADIUS_METERS) {
          let nearest: Station | null = null;
          let best = STATION_RADIUS_METERS;
          for (const station of this.sortedStations(state)) {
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
            const id = Math.max(0, ...this.sortedStations(state).map((s) => s.id)) + 1;
            candidate.stationId = id;
            newStation = { id, ...candidate.center };
            state.stations[String(id)] = newStation;
          }
        }
      }
    }

    const record = JSON.stringify([coordinates, reading]);
    const stmts: { sql: string; args: InValue[] }[] = [];

    if (newStation) {
      stmts.push({
        sql: `INSERT INTO stations (device_ns, id, latitude, longitude) VALUES (?, ?, ?, ?)
              ON CONFLICT(device_ns, id) DO UPDATE SET latitude = excluded.latitude, longitude = excluded.longitude`,
        args: [this.ns, newStation.id, newStation.latitude, newStation.longitude],
      });
    }

    if (record !== state.lastRecord) {
      const dayPht = phtDayString(now);
      const assignedStationId = gpsStatus === "assigned" ? candidate?.stationId ?? null : null;
      stmts.push({
        sql: `INSERT INTO snapshots (
                device_ns, captured_at, day_pht, gps_observed_at, station_id,
                latitude, longitude, gps_status,
                do_val, temp_val, ph_val, tur_val, tds_val
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          this.ns,
          now,
          dayPht,
          coordinates ? position?.firstSeenAt ?? null : null,
          assignedStationId,
          coordinates?.latitude ?? null,
          coordinates?.longitude ?? null,
          gpsStatus,
          reading.do,
          reading.temp,
          reading.ph,
          reading.tur,
          reading.tds,
        ],
      });
      stmts.push(this.rollupStatement(dayPht, "all", reading));
      stmts.push(this.rollupStatement(dayPht, assignedStationId === null ? "unassigned" : String(assignedStationId), reading));
    }

    const nextState: CollectorState = {
      lastPollAt: now,
      lastRecord: record,
      position,
      candidate,
      gpsStatus,
      stations: state.stations,
    };
    stmts.push({
      sql: `INSERT INTO collector_meta (device_ns, state_json) VALUES (?, ?)
            ON CONFLICT(device_ns) DO UPDATE SET state_json = excluded.state_json`,
      args: [this.ns, JSON.stringify(nextState)],
    });

    await this.client.batch(stmts, "write");
  }

  async overview(now: number, includeLocations = true): Promise<StationOverview> {
    const state = await this.loadState();
    const status =
      state.lastPollAt === null
        ? "waiting"
        : now - state.lastPollAt > collectionGapMs()
          ? "interrupted"
          : "collecting";
    return {
      stations: includeLocations ? this.sortedStations(state) : [],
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

  async history(
    filter: StationFilter,
    before: number | null,
    now: number,
    includeLocations = true,
    range?: HistoryRange,
  ): Promise<HistoryPage> {
    await this.ensureSchema();
    const st = stationWhere(filter);
    const rg = rangeWhere(range);
    const args: InValue[] = [this.ns, ...st.args, ...rg.args];
    let beforeSql = "";
    if (before !== null) {
      beforeSql = " AND id < ?";
      args.push(before);
    }
    args.push(PAGE_SIZE + 1);

    const res = await this.client.execute({
      sql: `SELECT id, captured_at, gps_observed_at, station_id, latitude, longitude, gps_status,
                   do_val, temp_val, ph_val, tur_val, tds_val
            FROM snapshots
            WHERE device_ns = ?${st.sql}${rg.sql}${beforeSql}
            ORDER BY id DESC
            LIMIT ?`,
      args,
    });

    const rows = res.rows.map((row) => rowToEntry(row as Record<string, unknown>, includeLocations));
    const entries = rows.slice(0, PAGE_SIZE);
    return {
      ...(await this.overview(now, includeLocations)),
      entries,
      nextCursor: rows.length > PAGE_SIZE ? entries[PAGE_SIZE - 1].id : null,
    };
  }

  async periodSummary(filter: StationFilter, range?: HistoryRange): Promise<PeriodSummary> {
    await this.ensureSchema();
    const aligned = isFullPhtDayAligned(range);
    if (!range || aligned) {
      const sk = stationKeyOf(filter);
      const args: InValue[] = [this.ns, sk];
      let daySql = "";
      if (aligned) {
        daySql = " AND day_pht >= ? AND day_pht <= ?";
        args.push(aligned.fromDay, aligned.toDay);
      }
      const res = await this.client.execute({
        sql: `SELECT day_pht, snapshot_count,
                     do_sum, do_n, do_min, do_max,
                     temp_sum, temp_n, temp_min, temp_max,
                     ph_sum, ph_n, ph_min, ph_max,
                     tur_sum, tur_n, tur_min, tur_max,
                     tds_sum, tds_n, tds_min, tds_max
              FROM daily_rollups
              WHERE device_ns = ? AND station_key = ?${daySql}
              ORDER BY day_pht ASC`,
        args,
      });

      const totals: Record<Parameter, { sum: number; n: number; min: number | null; max: number | null }> = {
        do: { sum: 0, n: 0, min: null, max: null },
        temp: { sum: 0, n: 0, min: null, max: null },
        ph: { sum: 0, n: 0, min: null, max: null },
        tur: { sum: 0, n: 0, min: null, max: null },
        tds: { sum: 0, n: 0, min: null, max: null },
      };
      let totalSnapshots = 0;
      const daily: DailySummaryRow[] = [];

      for (const raw of res.rows) {
        const row = raw as Record<string, unknown>;
        const count = Number(row.snapshot_count ?? 0);
        totalSnapshots += count;
        const avg = {} as Record<Parameter, number | null>;
        for (const key of PARAMETER_KEYS) {
          const sum = Number(row[`${key}_sum`] ?? 0);
          const n = Number(row[`${key}_n`] ?? 0);
          const min = toNum(row[`${key}_min`]);
          const max = toNum(row[`${key}_max`]);
          avg[key] = n > 0 ? sum / n : null;
          totals[key].sum += sum;
          totals[key].n += n;
          if (min !== null) totals[key].min = totals[key].min === null ? min : Math.min(totals[key].min, min);
          if (max !== null) totals[key].max = totals[key].max === null ? max : Math.max(totals[key].max, max);
        }
        daily.push({ day: String(row.day_pht), snapshots: count, avg });
      }

      const parameters = {} as Record<Parameter, ParameterStats>;
      for (const key of PARAMETER_KEYS) {
        const t = totals[key];
        parameters[key] = { avg: t.n > 0 ? t.sum / t.n : null, min: t.min, max: t.max, count: t.n };
      }
      return { totalSnapshots, daysRecorded: daily.length, parameters, daily };
    }

    // Fallback for sub-day arbitrary ranges
    const items: HistoryEntry[] = [];
    for await (const entry of this.readingsForExport(filter, false, range)) {
      items.push(entry);
    }
    return summarizeEntries(items);
  }

  async *readingsForExport(
    filter: StationFilter,
    includeLocations: boolean,
    range?: HistoryRange,
  ): AsyncIterableIterator<HistoryEntry> {
    await this.ensureSchema();
    const st = stationWhere(filter);
    const rg = rangeWhere(range);
    let cursor: number | null = null;

    while (true) {
      const args: InValue[] = [this.ns, ...st.args, ...rg.args];
      let beforeSql = "";
      if (cursor !== null) {
        beforeSql = " AND id < ?";
        args.push(cursor);
      }
      args.push(EXPORT_BATCH);

      const res = await this.client.execute({
        sql: `SELECT id, captured_at, gps_observed_at, station_id, latitude, longitude, gps_status,
                     do_val, temp_val, ph_val, tur_val, tds_val
              FROM snapshots
              WHERE device_ns = ?${st.sql}${rg.sql}${beforeSql}
              ORDER BY id DESC
              LIMIT ?`,
        args,
      });
      if (!res.rows.length) return;
      for (const row of res.rows) {
        yield rowToEntry(row as Record<string, unknown>, includeLocations);
      }
      cursor = Number((res.rows[res.rows.length - 1] as Record<string, unknown>).id);
    }
  }

  async recentReadings(since: number, now: number): Promise<{ t: number; reading: FirebaseReading }[]> {
    await this.ensureSchema();
    const res = await this.client.execute({
      sql: `SELECT captured_at, do_val, temp_val, ph_val, tur_val, tds_val
            FROM snapshots
            WHERE device_ns = ? AND captured_at >= ? AND captured_at <= ?
            ORDER BY captured_at ASC, id ASC`,
      args: [this.ns, since, now],
    });
    return res.rows.map((raw) => {
      const row = raw as Record<string, unknown>;
      return {
        t: Number(row.captured_at),
        reading: {
          do: toNum(row.do_val),
          temp: toNum(row.temp_val),
          ph: toNum(row.ph_val),
          tur: toNum(row.tur_val),
          tds: toNum(row.tds_val),
        },
      };
    });
  }

  async logForecast(entry: ForecastLogEntry): Promise<void> {
    await this.ensureSchema();
    const bucketKey = forecastBucketKey(entry.createdAt, entry.horizonMinutes);
    await this.client.execute({
      sql: `INSERT INTO forecast_log (device_ns, bucket_key, created_at, target_time, forecast, persistence, model_version, horizon_minutes)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(device_ns, bucket_key) DO UPDATE SET
              created_at = excluded.created_at,
              target_time = excluded.target_time,
              forecast = excluded.forecast,
              persistence = excluded.persistence,
              model_version = excluded.model_version,
              horizon_minutes = excluded.horizon_minutes`,
      args: [
        this.ns,
        bucketKey,
        entry.createdAt,
        entry.targetTime,
        entry.forecast,
        entry.persistence,
        entry.modelVersion,
        entry.horizonMinutes ?? 120,
      ],
    });
  }

  async logForecastIfAbsent(entry: ForecastLogEntry): Promise<boolean> {
    await this.ensureSchema();
    const bucketKey = forecastBucketKey(entry.createdAt, entry.horizonMinutes);
    const res = await this.client.execute({
      sql: `INSERT OR IGNORE INTO forecast_log (device_ns, bucket_key, created_at, target_time, forecast, persistence, model_version, horizon_minutes)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        this.ns,
        bucketKey,
        entry.createdAt,
        entry.targetTime,
        entry.forecast,
        entry.persistence,
        entry.modelVersion,
        entry.horizonMinutes ?? 120,
      ],
    });
    return (res.rowsAffected ?? 0) > 0;
  }

  async forecastLog(): Promise<ForecastLogEntry[]> {
    await this.ensureSchema();
    const res = await this.client.execute({
      sql: `SELECT created_at, target_time, forecast, persistence, model_version, horizon_minutes
            FROM forecast_log
            WHERE device_ns = ?
            ORDER BY created_at ASC`,
      args: [this.ns],
    });
    return res.rows.map((raw) => {
      const row = raw as Record<string, unknown>;
      return {
        createdAt: Number(row.created_at),
        targetTime: Number(row.target_time),
        forecast: Number(row.forecast),
        persistence: Number(row.persistence),
        modelVersion: String(row.model_version),
        horizonMinutes: Number(row.horizon_minutes ?? 120),
      };
    });
  }

  /** Helper used by the Firebase -> Turso migration script for idempotent bulk import. */
  async importSnapshot(entry: HistoryEntry): Promise<void> {
    await this.ensureSchema();
    const dayPht = phtDayString(entry.capturedAt);
    const stationKey = entry.stationId === null ? "unassigned" : String(entry.stationId);
    await this.client.batch(
      [
        {
          sql: `INSERT INTO snapshots (
                  device_ns, captured_at, day_pht, gps_observed_at, station_id,
                  latitude, longitude, gps_status,
                  do_val, temp_val, ph_val, tur_val, tds_val
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          args: [
            this.ns,
            entry.capturedAt,
            dayPht,
            entry.gpsObservedAt,
            entry.stationId,
            entry.coordinates?.latitude ?? null,
            entry.coordinates?.longitude ?? null,
            entry.gpsStatus,
            entry.reading.do,
            entry.reading.temp,
            entry.reading.ph,
            entry.reading.tur,
            entry.reading.tds,
          ],
        },
        this.rollupStatement(dayPht, "all", entry.reading),
        this.rollupStatement(dayPht, stationKey, entry.reading),
      ],
      "write",
    );
  }

  async close(): Promise<void> {
    this.client.close();
  }
}
