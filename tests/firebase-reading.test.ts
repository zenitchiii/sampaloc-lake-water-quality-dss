import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { parseFirebaseReading } from "../lib/firebase-reading.ts";

test("reads the export and rejects negative DO and TDS without discarding other sensors", () => {
  const exported = JSON.parse(readFileSync(new URL("../firmware/firebase-export.json", import.meta.url), "utf8"));
  assert.equal(Object.keys(exported.Settings).some((key) => key.endsWith("Link")), false);
  assert.deepEqual(parseFirebaseReading(exported.Data), {
    status: "ready",
    reading: { ph: 7.02, do: null, tds: null, tur: 0, temp: 28.94 },
  });
});

test("keeps zero readings and handles missing or invalid measurements independently", () => {
  assert.deepEqual(parseFirebaseReading({
    An_Val0: " ", An_Val1: 0, An_Val2: "65.5", An_Val3: "nan", DS18_TempC: "-127",
    SystemStatus: "2",
  }), {
    status: "ready",
    reading: { ph: null, do: 0, tds: 65.5, tur: null, temp: null },
  });
  assert.deepEqual(parseFirebaseReading(null), { status: "empty" });
  assert.deepEqual(parseFirebaseReading({ SystemStatus: "2" }), { status: "invalid" });
});
