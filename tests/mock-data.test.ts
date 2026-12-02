import test from "node:test";
import assert from "node:assert/strict";
import { PARAMETERS, PARAMETER_KEYS, dateBounds, nearestPoint, rangeStatus } from "../lib/mock-data.ts";
import { readingStatus } from "../lib/reading-status.ts";

test("range status uses inclusive raw boundaries and rejects missing or nonfinite measurements", () => {
  for (const key of PARAMETER_KEYS) {
    const { lo, hi } = PARAMETERS[key];
    assert.equal(rangeStatus(key, lo - .001), "Below Normal");
    assert.equal(rangeStatus(key, lo), "Normal");
    assert.equal(rangeStatus(key, hi), "Normal");
    assert.equal(rangeStatus(key, hi + .001), "Above Normal");
    for (const invalid of [null, NaN, Infinity]) assert.equal(rangeStatus(key, invalid), "Unavailable");
  }
});

test("stored reading badges use the study's cutoffs and preserve unclassified intervals", () => {
  for (const key of PARAMETER_KEYS) {
    const { lo, hi } = PARAMETERS[key];
    assert.equal(readingStatus(key, lo), "Normal");
    assert.equal(readingStatus(key, hi), "Normal");
    for (const invalid of [null, NaN, Infinity]) assert.equal(readingStatus(key, invalid), null);
  }

  assert.equal(readingStatus("do", 4.99), "Low");
  assert.equal(readingStatus("do", 10.162), "Above range");
  assert.equal(readingStatus("temp", 21.99), "Low");
  assert.equal(readingStatus("temp", 22), "Outside range");
  assert.equal(readingStatus("temp", 24.99), "Outside range");
  assert.equal(readingStatus("temp", 32.01), "Critical");
  assert.equal(readingStatus("ph", 6.49), "Low");
  assert.equal(readingStatus("ph", 8.51), "Critical");
  assert.equal(readingStatus("tur", 0.99), "Low");
  assert.equal(readingStatus("tur", 50.01), "Critical");
  assert.equal(readingStatus("tds", 49.99), "Low");
  assert.equal(readingStatus("tds", 800.01), "Outside range");
  assert.equal(readingStatus("tds", 899.99), "Outside range");
  assert.equal(readingStatus("tds", 900), "Critical");
  assert.equal(readingStatus("tds", 1000), "Critical");
  assert.equal(readingStatus("tds", 1000.01), "Outside range");
});

test("custom dates include the whole Philippine day and reject reversed or impossible dates", () => {
  const bounds = dateBounds("2026-11-12", "2026-11-12")!;
  assert.deepEqual(bounds, [Date.parse("2026-11-11T16:00:00Z"), Date.parse("2026-11-12T16:00:00Z")]);
  const samples = [bounds[0] - 1, bounds[0], bounds[1] - 1, bounds[1]];
  assert.deepEqual(samples.filter((time) => time >= bounds[0] && time < bounds[1]), [bounds[0], bounds[1] - 1]);
  for (const [start, end] of [["2026-02-30", "2026-03-01"], ["2026-11-13", "2026-11-12"], ["", "2026-11-12"], ["invalid", "invalid"]]) assert.equal(dateBounds(start, end), null);
});

test("chart inspection finds the nearest timestamp with irregular visit intervals", () => {
  const times = [100, 110, 800];
  assert.equal(nearestPoint(times, 400), 1);
  assert.equal(nearestPoint(times, -1), 0);
  assert.equal(nearestPoint(times, 999), 2);
  assert.equal(nearestPoint(times, 105), 0);
});

