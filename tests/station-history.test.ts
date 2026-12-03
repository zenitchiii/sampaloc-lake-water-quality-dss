import assert from "node:assert/strict";
import test from "node:test";
import { parseFirebaseCoordinates } from "../lib/firebase-reading.ts";
import { mapPointLink, mapPreview, LAKE_TEST_LOCATION } from "../lib/map-locations.ts";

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
  assert.equal(mapPreview({ map: "point", lat: "0", lon: "0" }), null);
  assert.equal(mapPreview({ map: "point", lat: ["14.079", "14.07"], lon: "121.33" }), null);
});
