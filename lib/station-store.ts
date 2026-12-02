import { DatabaseSync } from "node:sqlite";
import type { Coordinates, FirebaseReading } from "./firebase-reading.ts";
import {
  COLLECTION_INTERVAL_MS, GPS_UNCHANGED_MS, MAX_COLLECTION_GAP_MS, MAX_SNAPSHOTS, STATION_DWELL_MS, STATION_RADIUS_METERS,
  distanceMeters, type GpsStatus, type HistoryEntry, type HistoryPage, type Station, type StationFilter, type StationOverview,
} from "./station-history.ts";

type ObservedPosition = { coordinates: Coordinates; firstSeenAt: number; hasChanged: boolean };
type Candidate = { center: Coordinates; since: number; stationId: number | null };
type CollectorState = {
  lastPollAt: number | null;
  lastRecord: string | null;
  position: ObservedPosition | null;
  candidate: Candidate | null;
  gpsStatus: GpsStatus | null;
  lastReadingId?: number;
};
type StoredReading = {
  id: number;
  capturedAt: number;
  gpsObservedAt: number | null;
  stationId: number | null;
  latitude: number | null;
  longitude: number | null;
  gpsStatus: GpsStatus;
  reading: string;
};

const initialState: CollectorState = {
  lastPollAt: null, lastRecord: null, position: null, candidate: null, gpsStatus: null,
};
const PAGE_SIZE = 10;

function historyEntry({ latitude, longitude, reading, ...row }: StoredReading, includeLocations: boolean): HistoryEntry {
  return {
    ...row,
    stationId: includeLocations ? row.stationId : null,
    gpsObservedAt: includeLocations ? row.gpsObservedAt : null,
    gpsStatus: includeLocations ? row.gpsStatus : "missing",
    coordinates: includeLocations && latitude !== null && longitude !== null ? { latitude, longitude } : null,
    reading: JSON.parse(reading) as FirebaseReading,
  };
}

export class StationStore {
  private readonly db: DatabaseSync;

  constructor(path: string) {
    this.db = new DatabaseSync(path);
    this.db.exec(`
      PRAGMA busy_timeout = 5000;
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS stations (
        id INTEGER PRIMARY KEY,
        latitude REAL NOT NULL,
        longitude REAL NOT NULL
      );
      CREATE TABLE IF NOT EXISTS readings (
        id INTEGER PRIMARY KEY,
        capturedAt INTEGER NOT NULL,
        gpsObservedAt INTEGER,
        stationId INTEGER REFERENCES stations(id),
        latitude REAL,
        longitude REAL,
        gpsStatus TEXT NOT NULL,
        reading TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS readings_by_station ON readings(stationId, id DESC);
      CREATE INDEX IF NOT EXISTS readings_by_time ON readings(capturedAt);
      CREATE TABLE IF NOT EXISTS collector (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        state TEXT NOT NULL
      );
    `);
  }

  close() {
    this.db.close();
  }

  private state(): CollectorState {
    const row = this.db.prepare("SELECT state FROM collector WHERE id = 1").get();
    return row ? JSON.parse(row.state as string) as CollectorState : initialState;
  }

  private writeState(state: CollectorState) {
    this.db.prepare(`
      INSERT INTO collector (id, state) VALUES (1, ?)
      ON CONFLICT(id) DO UPDATE SET state = excluded.state
    `).run(JSON.stringify(state));
  }

  private highestReadingId() {
    const row = this.db.prepare("SELECT COALESCE(MAX(id), 0) AS id FROM readings").get();
    return Number(row?.id ?? 0);
  }

  private stations(): Station[] {
    return this.db.prepare("SELECT id, latitude, longitude FROM stations ORDER BY id").all() as Station[];
  }

  private candidateFor(coordinates: Coordinates, now: number): Candidate {
    let nearest: Station | null = null;
    let bestDistance = STATION_RADIUS_METERS;
    for (const station of this.stations()) {
      const distance = distanceMeters(station, coordinates);
      if (distance <= STATION_RADIUS_METERS && (nearest === null || distance < bestDistance)) {
        nearest = station;
        bestDistance = distance;
      }
    }
    return { center: nearest ?? coordinates, since: now, stationId: nearest?.id ?? null };
  }

  private write<T>(operation: () => T): T {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const result = operation();
      this.db.exec("COMMIT");
      return result;
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }

  capture(reading: FirebaseReading, coordinates: Coordinates | null, now: number) {
    this.write(() => this.saveCapture(reading, coordinates, now));
  }

  removeReading(id: number): boolean {
    return this.removeReadings(id, false) > 0;
  }

  removeReadingsThrough(id: number): number {
    return this.removeReadings(id, true);
  }

  private removeReadings(id: number, through: boolean): number {
    return this.write(() => {
      const previous = this.state();
      const lastReadingId = previous.lastReadingId ?? this.highestReadingId();
      const sql = through ? "DELETE FROM readings WHERE id <= ?" : "DELETE FROM readings WHERE id = ?";
      const removed = Number(this.db.prepare(sql).run(id).changes);
      if (removed > 0 && previous.lastReadingId === undefined) {
        this.writeState({ ...previous, lastReadingId });
      }
      return removed;
    });
  }

  private saveCapture(reading: FirebaseReading, coordinates: Coordinates | null, now: number) {
    const previous = this.state();
    if (previous.lastPollAt !== null && now - previous.lastPollAt < COLLECTION_INTERVAL_MS / 2) return;

    let position = previous.position;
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
        const gap = previous.lastPollAt !== null && now - previous.lastPollAt > MAX_COLLECTION_GAP_MS;
        candidate = previous.candidate;
        if (!candidate || gap || distanceMeters(candidate.center, coordinates) > STATION_RADIUS_METERS) {
          candidate = this.candidateFor(coordinates, now);
        }
        gpsStatus = "settling";
        if (now - candidate.since >= STATION_DWELL_MS) {
          gpsStatus = "assigned";
          if (candidate.stationId === null) {
            const station = this.db.prepare("INSERT INTO stations (latitude, longitude) VALUES (?, ?)")
              .run(candidate.center.latitude, candidate.center.longitude);
            candidate.stationId = Number(station.lastInsertRowid);
          }
          if (previous.gpsStatus !== "assigned") {
            this.db.prepare(`
              UPDATE readings SET stationId = ?, gpsStatus = 'assigned'
              WHERE stationId IS NULL AND gpsStatus = 'settling' AND capturedAt >= ?
            `).run(candidate.stationId, candidate.since);
          }
        }
      }
    }

    const record = JSON.stringify([coordinates, reading]);
    // Keep IDs increasing so a retried delete cannot target a newer capture.
    let lastReadingId = previous.lastReadingId ?? this.highestReadingId();
    if (record !== previous.lastRecord) {
      this.db.prepare(`
        INSERT INTO readings (id, capturedAt, gpsObservedAt, stationId, latitude, longitude, gpsStatus, reading)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(++lastReadingId, now, coordinates ? position?.firstSeenAt ?? null : null,
        gpsStatus === "assigned" ? candidate?.stationId ?? null : null,
        coordinates?.latitude ?? null, coordinates?.longitude ?? null, gpsStatus, JSON.stringify(reading));
    }

    this.writeState({ lastPollAt: now, lastRecord: record, position, candidate, gpsStatus, lastReadingId });
    this.db.prepare(`
      DELETE FROM readings WHERE id IN (
        SELECT id FROM readings ORDER BY id DESC LIMIT -1 OFFSET ?
      )
    `).run(MAX_SNAPSHOTS);
  }

  history(filter: StationFilter, before: number | null, now: number, includeLocations = true): HistoryPage {
    this.db.exec("BEGIN");
    try {
      const page = this.readHistory(includeLocations ? filter : "all", before, now, includeLocations);
      this.db.exec("COMMIT");
      return page;
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }

  private readHistory(filter: StationFilter, before: number | null, now: number, includeLocations: boolean): HistoryPage {
    const { statement, parameters } = this.readingsQuery(filter, before);
    const rows = statement.all(...parameters, PAGE_SIZE + 1) as StoredReading[];
    const entries = rows.slice(0, PAGE_SIZE).map((row) => historyEntry(row, includeLocations));
    return {
      ...this.overview(now, includeLocations),
      entries,
      nextCursor: rows.length > PAGE_SIZE ? entries[PAGE_SIZE - 1].id : null,
    };
  }

  *readingsForExport(filter: StationFilter, includeLocations: boolean): IterableIterator<HistoryEntry> {
    const { statement, parameters } = this.readingsQuery(includeLocations ? filter : "all", null);
    for (const row of statement.iterate(...parameters, -1)) {
      yield historyEntry(row as StoredReading, includeLocations);
    }
  }

  private readingsQuery(filter: StationFilter, before: number | null) {
    const clauses: string[] = [];
    const parameters: number[] = [];
    if (before !== null) {
      clauses.push("id < ?");
      parameters.push(before);
    }
    if (filter === "unassigned") {
      clauses.push("stationId IS NULL");
    } else if (filter !== "all") {
      clauses.push("stationId = ?");
      parameters.push(filter);
    }
    const where = clauses.length ? "WHERE " + clauses.join(" AND ") : "";
    return { statement: this.db.prepare(`SELECT * FROM readings ${where} ORDER BY id DESC LIMIT ?`), parameters };
  }

  overview(now: number, includeLocations = true): StationOverview {
    const state = this.state();
    const status = state.lastPollAt === null ? "waiting"
      : now - state.lastPollAt > MAX_COLLECTION_GAP_MS ? "interrupted" : "collecting";
    return {
      stations: includeLocations ? this.stations() : [],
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
}
