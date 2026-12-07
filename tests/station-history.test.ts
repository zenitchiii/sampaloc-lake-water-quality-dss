import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { parseFirebaseCoordinates } from "../lib/firebase-reading.ts";
import { mapPointLink, mapPreview, LAKE_TEST_LOCATION } from "../lib/map-locations.ts";
import { parseHistoryRange } from "../lib/station-history.ts";

const place = { latitude: 14.078, longitude: 121.333 };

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
  assert.deepEqual(mapPreview({ map: "point", lat: "0", lon: "0" }), null);
  assert.deepEqual(mapPreview({ map: "point", lat: ["14.079", "14.07"], lon: "121.33" }), null);
});

test("history range parser rejects partial, non-numeric and reversed bounds", () => {
  const parsed = (from: string | null, to: string | null) =>
    parseHistoryRange(new URLSearchParams(from === null ? {} : { from, to: to ?? "" }));
  assert.deepEqual(parseHistoryRange(new URLSearchParams()), { invalid: false });
  assert.deepEqual(parsed("100", "200"), { invalid: false, range: { from: 100, to: 200 } });
  assert.equal(parsed("100", null).invalid, true);
  assert.equal(parsed("x", "200").invalid, true);
  assert.equal(parsed("200", "100").invalid, true);
});

test("History date filter defaults to Today and reaches the export query", () => {
  const source = readFileSync(new URL("../components/station-history.tsx", import.meta.url), "utf8");
  assert.match(source, /useState<"all" \| "today" \| "pick" \| "month">\("today"\)/);
  assert.match(source, /<option value="today">Today<\/option>/);
  assert.match(source, /<option value="month">Pick month<\/option>/);
  assert.match(source, /type="date"/);
  assert.match(source, /type="month"/);
  assert.match(source, /query\.set\("from"/);
  for (const file of ["history", "history/export"]) {
    const route = readFileSync(new URL(`../app/api/${file}/route.ts`, import.meta.url), "utf8");
    assert.match(route, /parseHistoryRange/);
  }
});
