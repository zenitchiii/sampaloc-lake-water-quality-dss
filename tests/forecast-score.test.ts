import test from "node:test";
import assert from "node:assert/strict";
import { matchForecasts, metrics, scoreForecasts } from "../lib/forecast-score.ts";

const at = Date.UTC(2026, 11, 15, 4, 0); // 12:00 Manila
const target = at + 120 * 60_000;
const entry = (createdAt: number, targetTime: number, forecast: number, persistence: number) => ({
  createdAt, targetTime, forecast, persistence, modelVersion: "do-2h-v1.1-feb2026",
});
const reading = (t: number, value: number) => ({ t, do: value });

test("actual is the last snapshot at or before target when the next one is within ten minutes", () => {
  const result = matchForecasts(
    [entry(at, target, 6, 5)],
    [reading(target - 6 * 60_000, 5.5), reading(target - 2 * 60_000, 6.1), reading(target + 3 * 60_000, 6.4)],
  );
  assert.equal(result.unscored.length, 0);
  assert.deepEqual(result.scored, [{ day: "2026-12-15", forecast: 6, persistence: 5, actual: 6.1 }]);
});

test("exact-timestamp tail reading at targetTime is scored without needing a later snapshot", () => {
  const result = matchForecasts(
    [entry(at, target, 6, 5)],
    [reading(target - 5 * 60_000, 5.8), reading(target, 6.25)],
  );
  assert.equal(result.unscored.length, 0);
  assert.deepEqual(result.scored, [{ day: "2026-12-15", forecast: 6, persistence: 5, actual: 6.25 }]);
});

test("a wider snapshot gap or no later snapshot is reported unscored", () => {
  const result = matchForecasts(
    [entry(at, target, 6, 5), entry(at + 24 * 3600_000, target + 24 * 3600_000, 6, 5), entry(at + 48 * 3600_000, target + 48 * 3600_000, 6, 5)],
    [reading(target - 60_000, 6), reading(target + 3 * 60_000, 7)],
  );
  assert.deepEqual(result.scored, [{ day: "2026-12-15", forecast: 6, persistence: 5, actual: 6 }]);
  assert.deepEqual(result.unscored, ["2026-12-16", "2026-12-17"]);
});

test("metrics report RMSE, MAE and R2 against the actuals", () => {
  const result = metrics([1, 2, 3], [1, 2, 4]);
  assert.equal(result.n, 3);
  assert.ok(Math.abs(result.rmse! - Math.sqrt(1 / 3)) < 1e-12);
  assert.ok(Math.abs(result.mae! - 1 / 3) < 1e-12);
  assert.ok(Math.abs(result.r2! - 0.5) < 1e-12);
  assert.equal(metrics([], []).n, 0);
});

test("scoring groups by day, pools, and counts model wins over persistence", () => {
  const pairs = [
    { day: "2026-12-15", forecast: 6, persistence: 5, actual: 6 },
    { day: "2026-12-16", forecast: 6, persistence: 5, actual: 5 },
  ];
  const { byDay, pooled } = scoreForecasts(pairs);
  assert.deepEqual(Object.keys(byDay), ["2026-12-15", "2026-12-16"]);
  assert.equal(byDay["2026-12-15"].modelWins, 1);
  assert.equal(byDay["2026-12-16"].modelWins, 0);
  assert.equal(pooled.model.n, 2);
  assert.equal(pooled.persistence.n, 2);
  assert.equal(pooled.modelWins, 0.5);
});
