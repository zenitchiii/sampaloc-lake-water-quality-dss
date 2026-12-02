import assert from "node:assert/strict";
import test from "node:test";
import { parseFirebaseCoordinates } from "../lib/firebase-reading.ts";
import { mapPointLink, mapPreview, LAKE_TEST_LOCATION } from "../lib/map-locations.ts";
import { COLLECTION_INTERVAL_MS as STEP, GPS_UNCHANGED_MS, STATION_DWELL_MS } from "../lib/station-history.ts";
import { StationStore } from "../lib/station-store.ts";

const place = { latitude: 14.078, longitude: 121.333 };
const nearby = { ...place, latitude: 14.07802 };
const other = { ...place, latitude: 14.079 };
const otherNearby = { ...other, latitude: 14.07902 };
const water = { do: 5, ph: 7, temp: 27, tur: 10, tds: null };

test("parses coordinate strings and rejects missing, placeholder, and out-of-range positions", () => {
  assert.deepEqual(parseFirebaseCoordinates({ GPS_Lat_Cur: "14.078", GPS_Lon_Cur: 121.333 }), place);
  assert.equal(parseFirebaseCoordinates({ GPS_Lat_Cur: "0.0", GPS_Lon_Cur: 0 }), null);
  assert.equal(parseFirebaseCoordinates({ GPS_Lat_Cur: 14.078 }), null);
  assert.equal(parseFirebaseCoordinates({ GPS_Lat_Cur: 91, GPS_Lon_Cur: 121.333 }), null);
});

test("opens historical coordinates in the station map and rejects invalid links", () => {
  const link = new URL(mapPointLink(LAKE_TEST_LOCATION), "http://localhost:3000");
  assert.equal(link.pathname, "/dashboard");
  assert.deepEqual(mapPreview(Object.fromEntries(link.searchParams)), { kind: "point", coordinates: LAKE_TEST_LOCATION });
  assert.deepEqual(mapPreview({ map: "test" }), { kind: "test" });
  assert.equal(mapPreview({ map: "point", lat: "0", lon: "0" }), null);
  assert.equal(mapPreview({ map: "point", lat: ["14.079", "14.07"], lon: "121.33" }), null);
});

test("groups readings after a consistent GPS dwell and keeps earlier unverified readings unassigned", (t) => {
  const store = new StationStore(":memory:");
  t.after(() => store.close());
  store.capture(water, place, 0);
  store.capture(water, nearby, STEP);
  assert.equal(store.history("all", null, STEP).stations.length, 0);

  for (let now = 2 * STEP; now <= STEP + STATION_DWELL_MS; now += STEP) {
    store.capture(water, nearby, now);
  }
  const end = STEP + STATION_DWELL_MS;
  const history = store.history("all", null, end);
  assert.deepEqual(history.stations.map(({ id }) => id), [1]);
  assert.equal(history.collection.stationId, 1);
  assert.deepEqual(history.collection.coordinates, nearby);
  assert.equal(history.collection.gpsObservedAt, STEP);
  assert.deepEqual(history.entries.map(({ stationId }) => stationId), [1, null]);
  assert.equal(history.entries[0].gpsObservedAt, STEP);
  assert.equal(history.entries[0].capturedAt, STEP);
  assert.equal(store.history("unassigned", null, end).entries[0].gpsStatus, "unverified");
  const sensorHistory = store.history(1, null, end, false);
  assert.deepEqual(sensorHistory.entries.map(({ id }) => id), history.entries.map(({ id }) => id));
  assert.ok(sensorHistory.entries.every(({ stationId, coordinates }) => stationId === null && coordinates === null));
  assert.deepEqual(sensorHistory.stations, []);
  assert.equal(sensorHistory.collection.coordinates, null);
  assert.equal(store.overview(end).collection.stationId, 1);
});

test("uses a new group for a distant dwell and reuses the first group when the device returns", (t) => {
  const store = new StationStore(":memory:");
  t.after(() => store.close());
  store.capture(water, place, 0);
  let now = STEP;
  for (const coordinates of [nearby, other, place]) {
    const end = now + STATION_DWELL_MS;
    for (; now <= end; now += STEP) store.capture(water, coordinates, now);
    store.capture(water, { ...place, latitude: 14.082 }, now);
    now += STEP;
  }
  const history = store.history("all", null, now);
  assert.deepEqual(history.stations.map(({ id }) => id), [1, 2]);
  assert.deepEqual(history.entries.map(({ stationId }) => stationId), [null, 1, null, 2, null, 1, null]);
  assert.equal(store.history(1, null, now).entries.length, 2);
});

test("requires a new dwell after collection is interrupted", (t) => {
  const store = new StationStore(":memory:");
  t.after(() => store.close());
  store.capture(water, place, 0);
  store.capture(water, nearby, STEP);
  store.capture({ ...water, do: 6 }, nearby, STEP + STATION_DWELL_MS);
  const history = store.history("all", null, STEP + STATION_DWELL_MS);
  assert.equal(history.stations.length, 0);
  assert.equal(history.collection.gpsStatus, "settling");
  assert.equal(store.history("all", null, 10 * STEP + STATION_DWELL_MS).collection.status, "interrupted");
});

test("saves missing and unchanged GPS as unassigned with the original observation time", (t) => {
  const store = new StationStore(":memory:");
  t.after(() => store.close());
  store.capture(water, other, 0);
  store.capture(water, otherNearby, STEP);
  const staleAt = STEP + GPS_UNCHANGED_MS;
  for (let now = 2 * STEP; now < staleAt; now += STEP) {
    store.capture(water, otherNearby, now);
  }
  assert.equal(store.history("all", null, staleAt - STEP).collection.stationId, 1);
  store.capture({ ...water, do: 7 }, otherNearby, staleAt);
  store.capture({ ...water, do: 8 }, null, staleAt + STEP);
  const history = store.history("unassigned", null, staleAt + STEP);
  assert.deepEqual(history.entries.slice(0, 2).map((entry) => entry.gpsStatus), ["missing", "unverified"]);
  assert.equal(history.entries[1].gpsObservedAt, STEP);
  assert.equal(history.collection.gpsStatus, "missing");
  assert.deepEqual(history.collection.coordinates, otherNearby);
  assert.equal(history.collection.stationId, null);
});

test("pages through changes without duplicating unchanged snapshots or rapid polls", (t) => {
  const store = new StationStore(":memory:");
  t.after(() => store.close());
  for (let n = 0; n < 24; n++) {
    store.capture({ ...water, do: n }, null, n * STEP);
    store.capture(water, null, n * STEP + 100);
  }
  store.capture({ ...water, do: 23 }, null, 24 * STEP);
  const first = store.history("all", null, 24 * STEP);
  const second = store.history("all", first.nextCursor, 24 * STEP);
  const third = store.history("all", second.nextCursor, 24 * STEP);
  assert.deepEqual([first.entries.length, second.entries.length, third.entries.length], [10, 10, 4]);
  assert.equal(third.nextCursor, null);
  assert.deepEqual([...first.entries, ...second.entries, ...third.entries].map((entry) => entry.reading.do),
    Array.from({ length: 24 }, (_, index) => 23 - index));
});

test("deletes only the selected capture and never reuses its ID", (t) => {
  const store = new StationStore(":memory:");
  t.after(() => store.close());
  const latest = { ...water, do: 6 };
  store.capture(water, null, 0);
  store.capture(latest, null, STEP);
  const original = store.history("all", null, STEP).entries;

  assert.equal(store.removeReading(original[0].id), true);
  store.capture(latest, null, 2 * STEP);
  assert.deepEqual(store.history("all", null, 2 * STEP).entries, [original[1]]);

  store.capture({ ...water, do: 7 }, null, 3 * STEP);
  assert.equal(store.removeReading(original[0].id), false);
  const remaining = store.history("all", null, 3 * STEP).entries;
  assert.ok(remaining[0].id > original[0].id);
  assert.deepEqual(remaining.map((entry) => entry.reading.do), [7, 5]);
});

test("bulk deletion removes earlier pages and preserves captures newer than the confirmed snapshot", (t) => {
  const store = new StationStore(":memory:");
  t.after(() => store.close());
  for (let i = 0; i < 12; i++) store.capture({ ...water, do: i }, null, i * STEP);
  const through = store.history("all", null, 11 * STEP).entries[0].id;
  store.capture({ ...water, do: 12 }, null, 12 * STEP);
  assert.equal(store.removeReadingsThrough(through), 12);
  assert.equal(store.removeReadingsThrough(through), 0);
  assert.deepEqual(store.history("all", null, 12 * STEP).entries.map((entry) => entry.reading.do), [12]);
});

test("prunes the oldest snapshots so stored history stays bounded", (t) => {
  const store = new StationStore(":memory:");
  t.after(() => store.close());
  const cap = 2000;
  for (let i = 0; i <= cap; i++) store.capture({ ...water, do: i % 10 }, null, i * STEP);
  const entries = [...store.readingsForExport("all", false)];
  assert.equal(entries.length, cap);
  assert.equal(entries[0].reading.do, 0);
  assert.equal(entries.at(-1)!.reading.do, 1);
});
