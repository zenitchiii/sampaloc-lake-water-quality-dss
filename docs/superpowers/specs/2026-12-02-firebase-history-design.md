# Firebase-backed sensor history — design

Date: 2026-12-02

## Intent and why

The website currently stores timestamped sensor snapshots in SQLite on a local disk. That works on a persistent Node host but fails on Vercel (`ENOENT: mkdir /var/task/.data`) and is limited by Railway Free's 0.5 GB volume. The team wants history to survive host changes and to be large enough to support the future DO estimate and regression work without a rolling 2000-snapshot prune.

Move snapshot persistence to the Firebase Realtime Database the team already owns:
`https://sampaloclake-water-quality-dss-default-rtdb.asia-southeast1.firebasedatabase.app`.

The device database (`https://arduinoproject-7c8cf-default-rtdb.firebaseio.com`) stays as-is. The new database is the history/durable store; its config URL and secret are server-only.

## Goals

- History, overview, recent captures, and Excel export work on any host, including Vercel.
- No local SQLite file, no `GPS_HISTORY_DIR`, no volume requirement, no snapshot cap.
- Existing 19 local snapshots are migrated into the new database.
- Public visitors can only read; writes use a server-side Firebase database secret.

## Non-goals / anti-goals

- No change to ESP32 firmware or the device data path.
- No fitted model or prediction/regression implementation — those pages stay unavailable until a model artifact exists.
- No public write access and no secret in browser bundles, Git, or README.
- No silent fallback to mock/sample history when the database is unreachable.

## Constraints already decided

- Auth: Firebase **database secret** stored in `HISTORY_FIREBASE_SECRET`; URL in `HISTORY_FIREBASE_URL`. The human sets these in the host's environment; the agent never needs to see the value.
- Device data remains at `FIREBASE_DATABASE_URL` with public read access.
- Snapshot cadence stays at 15 seconds, saving only changed readings as today.
- GPS station grouping is optional (`GPS_STATION_TRACKING=1`) and must keep its current dwell/radius semantics.
- Collector topology: exactly one long-lived Railway Free service is the writer. Vercel is not used for this deployment, so the existing 15-second in-process collector stays valid; no cron or HTTP trigger is needed.
- All history reads are server-side through the API using the secret. Public visitors never read the history database directly, so no public RTDB rules or indexes are part of this work.
- Snapshots are namespaced by device hostname (`History/<device-host>/...`) so a changed or additional device URL cannot merge histories.

## Migration decisions

- Migrate data only: the 19 local snapshots keep their readings, times, and coordinates; collector `meta` is rebuilt fresh because GPS tracking is off by default and those snapshots have no station assignment.
- The target path is assumed empty. The migration skips any key that already exists and never overwrites live captures.
- The source is the WAL-mode SQLite file in `.data/<device-host>.sqlite`; the script must read that authoritative file, not a copy of an older checkpoint.

## Proposed data model

```text
/LSPU_WATER_QUALITY/History/
  <device-host>/
    snapshots/<zero-padded id> = {
      capturedAt, reading, coordinates, gpsObservedAt, stationId, gpsStatus
    }
    meta = {
      lastPollAt, lastRecord, position, candidate, gpsStatus,
      lastReadingId, stations: { "1": { latitude, longitude }, ... }
    }
```

Zero-padded numeric keys allow ordered paging with `orderBy="$key"` plus `limitToLast` and a cursor. `meta` holds the collector state and station table currently kept in SQLite.

## Parts left to the builder

- Replace `StationStore` with an async Firebase-backed store exposing the same operations used by `/api/history`, `/api/history/export`, and the collector: `capture`, `overview`, `history`, `readingsForExport`, and delete if those routes stay.
- Port the GPS dwell/station assignment logic from `lib/station-store.ts` into the new store without changing its rules.
- Update `instrumentation.ts` and `lib/station-collector.ts` to use the new store; remove `lib/station-store.ts`, `GPS_HISTORY_DIR`, and the 2000-snapshot prune added in `627f6a5`.
- Add a one-off migration script that reads the local SQLite snapshots and writes them to the new database using the secret from the environment.
- Export must page through ordered keys and build the workbook incrementally. Never truncate to one page or silently drop rows.
- `meta` stays as one small node; a single writer makes contention a non-issue.
- Tests use a local fake of the Firebase REST surface: no network in unit tests. Keep behavioral coverage for paging, station grouping, and export.
- Verify with `npm test`, `npm run typecheck`, `npm run build`, plus a live read against the new database once the human sets the env vars.

## Decisions confirmed

- Delete is removed: no Delete buttons, no DELETE API route, and no `canDelete` response field. Visitors and localhost developers cannot destroy shared snapshots.
