import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { FORECAST_HORIZONS, forecastDO, parseForecastHorizon, type Sample } from "../lib/do-forecast.ts";

const noon = Date.UTC(2026, 11, 15, 4, 0); // 12:00 Asia/Manila
const t = Math.floor(noon / 60_000) * 60_000 - 60_000; // last complete minute
const MIN = 60_000;
const steady: Sample[] = Array.from({ length: 21 }, (_, i) => ({
  t: t - i * MIN, pH: 7.6, DO: 5.8, TDS: 116.18, NTU: 5.4, Temp: 26.4,
}));
const fresh = { lastPollAt: noon };

test("stale collector poll refuses a forecast", () => {
  const result = forecastDO(steady, noon, { lastPollAt: noon - 4 * MIN });
  assert.equal(result.ok, false);
  if (!result.ok) assert.match(result.reason, /not updated recently/);
});

test("forecast is refused outside the validated Manila morning window", () => {
  const result = forecastDO(steady, Date.UTC(2026, 11, 15, 0, 0), fresh);
  assert.equal(result.ok, false);
  if (!result.ok) assert.match(result.reason, /9:00–14:00/);
});

test("steady readings use the last complete minute and the retrained artifact", () => {
  const result = forecastDO(steady, noon, fresh);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.version, "do-2h-v1.1-feb2026");
  assert.equal(result.persistence, 5.8);
  assert.equal(result.targetTime, t + 120 * MIN);
  assert.ok(Math.abs(result.forecast - 6.370961913614996) < 1e-9);
});

test("missing minutes are carried forward up to ten minutes", () => {
  const sparse = [steady[5], steady[20]]; // 11:54 and 11:39, ten-minute carry-in each way
  const result = forecastDO(sparse, noon, fresh);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.persistence, 5.8);
});

test("runtime and training forward-fill limits stay equal", () => {
  const runtime = readFileSync(new URL("../lib/do-forecast.ts", import.meta.url), "utf8");
  const training = readFileSync(new URL("../scripts/train-do-models.ts", import.meta.url), "utf8");
  assert.match(runtime, /FFILL\s*=\s*10\b/);
  assert.match(training, /FFILL_MIN\s*=\s*10\b/);
});

test("multi-horizon forecasts produce valid targets and enforce horizon-specific Manila windows", () => {
  assert.equal(parseForecastHorizon(null), 120);
  assert.equal(parseForecastHorizon("30"), 30);
  assert.equal(parseForecastHorizon("99"), null);

  for (const horizon of FORECAST_HORIZONS) {
    const result = forecastDO(steady, noon, { ...fresh, horizon });
    assert.equal(result.ok, true, `horizon ${horizon}m should succeed at noon`);
    if (!result.ok) continue;
    assert.equal(result.horizonMinutes, horizon);
    assert.equal(result.targetTime, t + horizon * MIN);
    assert.ok(Number.isFinite(result.forecast));
  }

  // 1:30 PM Manila: valid for 2h (9:00-14:00) but outside 3h (9:00-13:00)
  const oneThirtyPm = Date.UTC(2026, 11, 15, 5, 30);
  const t1330 = Math.floor(oneThirtyPm / MIN) * MIN - MIN;
  const afternoon: Sample[] = Array.from({ length: 21 }, (_, i) => ({
    t: t1330 - i * MIN, pH: 7.6, DO: 5.8, TDS: 116.18, NTU: 5.4, Temp: 26.4,
  }));
  const r3h = forecastDO(afternoon, oneThirtyPm, { lastPollAt: oneThirtyPm, horizon: 180 });
  assert.equal(r3h.ok, false);
  if (!r3h.ok) assert.match(r3h.reason, /9:00–13:00/);
  const r1h = forecastDO(afternoon, oneThirtyPm, { lastPollAt: oneThirtyPm, horizon: 60 });
  assert.equal(r1h.ok, true);
});

test("missing optional sensors (NTU and TDS) do not block DO forecasting", () => {
  const coreOnly: Sample[] = steady.map((s) => ({ ...s, NTU: null, TDS: null }));
  const result = forecastDO(coreOnly, noon, fresh);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.persistence, 5.8);
  assert.ok(Number.isFinite(result.forecast));
});
