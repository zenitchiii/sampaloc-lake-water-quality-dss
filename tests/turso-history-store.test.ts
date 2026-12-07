import assert from "node:assert/strict";
import test from "node:test";
import { TursoHistoryStore } from "../lib/turso-history-store.ts";
import { monthBounds } from "../lib/mock-data.ts";

const reading = (doVal: number, temp = 27.0, ph = 7.8, tur = 12, tds = 118) => ({
  do: doVal,
  temp,
  ph,
  tur,
  tds,
});

test("TursoHistoryStore captures changed snapshots, maintains daily_rollups, and computes monthly summaries", async () => {
  const store = new TursoHistoryStore(":memory:", undefined, "test-device.local");
  const dec1 = Date.parse("2026-12-01T09:00:00+08:00");
  const dec2 = Date.parse("2026-12-02T10:00:00+08:00");
  const nov30 = Date.parse("2026-11-30T15:00:00+08:00");

  await store.capture(reading(4.5, 26.0, 7.2, 10, 110), null, nov30);
  await store.capture(reading(6.0, 27.0, 7.5, 12, 115), null, dec1);
  // Duplicate reading (unchanged) should not create a new snapshot
  await store.capture(reading(6.0, 27.0, 7.5, 12, 115), null, dec1 + 20_000);
  await store.capture(reading(8.0, 29.0, 8.1, 16, 125), null, dec1 + 60_000);
  await store.capture(reading(7.0, 28.0, 7.8, 14, 120), null, dec2);

  const bounds = monthBounds("2026-12")!;
  const page = await store.history("all", null, dec2 + 5_000, false, { from: bounds[0], to: bounds[1] });
  assert.equal(page.entries.length, 3);
  assert.equal(page.entries[0].reading.do, 7.0);
  assert.equal(page.nextCursor, null);

  const summary = await store.periodSummary("all", { from: bounds[0], to: bounds[1] });
  assert.equal(summary.totalSnapshots, 3);
  assert.equal(summary.daysRecorded, 2);
  assert.equal(summary.parameters.do.avg, 7.0);
  assert.equal(summary.parameters.do.min, 6.0);
  assert.equal(summary.parameters.do.max, 8.0);
  assert.equal(summary.daily.length, 2);
  assert.equal(summary.daily[0].day, "2026-12-01");
  assert.equal(summary.daily[0].snapshots, 2);
  assert.equal(summary.daily[0].avg.do, 7.0);
  assert.equal(summary.daily[1].day, "2026-12-02");
  assert.equal(summary.daily[1].avg.do, 7.0);

  await store.close();
});

test("TursoHistoryStore paginates, streams export, and logs multi-horizon forecasts without overwriting", async () => {
  const store = new TursoHistoryStore(":memory:", undefined, "test-device.local");
  const start = Date.parse("2026-12-10T09:00:00+08:00");
  for (let i = 0; i < 14; i++) {
    await store.capture(reading(5.0 + i * 0.2), null, start + i * 20_000);
  }

  const p1 = await store.history("all", null, start + 300_000, false);
  assert.equal(p1.entries.length, 10);
  assert.ok(p1.nextCursor !== null);

  const p2 = await store.history("all", p1.nextCursor, start + 300_000, false);
  assert.equal(p2.entries.length, 4);
  assert.equal(p2.nextCursor, null);

  const exported = [];
  for await (const row of store.readingsForExport("all", false)) exported.push(row);
  assert.equal(exported.length, 14);

  const wrote2h = await store.logForecastIfAbsent({
    createdAt: start,
    targetTime: start + 120 * 60_000,
    forecast: 6.5,
    persistence: 6.0,
    modelVersion: "do-2h-v1.1-feb2026",
    horizonMinutes: 120,
  });
  const dup2h = await store.logForecastIfAbsent({
    createdAt: start + 30_000,
    targetTime: start + 120 * 60_000,
    forecast: 9.9,
    persistence: 6.0,
    modelVersion: "do-2h-v1.1-feb2026",
    horizonMinutes: 120,
  });
  const wrote1h = await store.logForecastIfAbsent({
    createdAt: start + 30_000,
    targetTime: start + 60 * 60_000,
    forecast: 6.2,
    persistence: 6.0,
    modelVersion: "do-1h-v1.1-feb2026",
    horizonMinutes: 60,
  });
  assert.equal(wrote2h, true);
  assert.equal(dup2h, false);
  assert.equal(wrote1h, true);

  const logs = await store.forecastLog();
  assert.equal(logs.length, 2);
  assert.equal(logs[0].forecast, 6.5);
  assert.equal(logs[1].horizonMinutes, 60);

  await store.close();
});
