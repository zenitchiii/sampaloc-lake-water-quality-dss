import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PARAMETERS, PARAMETER_KEYS, dateBounds, nearestPoint, rangeStatus } from "../lib/mock-data.ts";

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

test("reading badges use the agreed range labels", () => {
  const source = readFileSync(new URL("../components/reading-status.tsx", import.meta.url), "utf8");
  assert.match(source, /rangeStatus/);
  assert.doesNotMatch(source, /Critical|Outside range|Above range|\bLow\b/);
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

test("chart shades the selected parameter's normal range behind the readings", () => {
  const source = readFileSync(new URL("../components/interactive-chart.tsx", import.meta.url), "utf8");
  assert.match(source, /chart-normal-band/);
  assert.match(source, /y\(p\.hi\)/);
  assert.match(source, /y\(p\.lo\)/);
  const css = readFileSync(new URL("../app/dashboard.css", import.meta.url), "utf8");
  assert.match(css, /\.chart-normal-band/);
});

