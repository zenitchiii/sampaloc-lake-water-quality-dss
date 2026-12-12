import test from "node:test";
import assert from "node:assert/strict";

process.env.FIREBASE_DATABASE_URL = "https://arduinoproject-7c8cf-default-rtdb.firebaseio.com";
process.env.HISTORY_FIREBASE_URL = "https://sampaloclake-water-quality-dss-default-rtdb.asia-southeast1.firebasedatabase.app";
process.env.HISTORY_FIREBASE_SECRET = "secret";

const { GET } = await import("../app/api/prediction/route.ts");
const NS = "arduinoproject-7c8cf-default-rtdb-firebaseio-com";
const ROOT = `/LSPU_WATER_QUALITY/History/${NS}`;
const SNAPSHOTS = `${ROOT}/snapshots.json`;
const LOG = `${ROOT}/forecast_log`;
const noon = Date.UTC(2026, 11, 15, 4, 0); // 12:00 Manila, inside the 15–17 logging window
const minute = 60_000;
const lastMinute = (now: number) => Math.floor(now / minute) * minute - minute;

function fakeHistory(now: number, lastPollAt: number = now) {
  const puts: { path: string; body: unknown }[] = [];
  const t = lastMinute(now);
  const snapshots = Object.fromEntries(Array.from({ length: 21 }, (_, i) => [
    String(i + 1).padStart(19, "0"),
    { capturedAt: t - i * minute, reading: { ph: 7.6, do: 5.8, tds: 116.18, tur: 5.4, temp: 26.4 } },
  ]));
  const impl = async (input: string | URL, init?: RequestInit): Promise<Response> => {
    const url = new URL(String(input));
    if (url.pathname === SNAPSHOTS && (init?.method ?? "GET") === "GET") {
      assert.ok(Number(url.searchParams.get("limitToLast")) >= 140, "35-minute read needs a bounded tail");
      return Response.json(snapshots);
    }
    if (url.pathname === `${ROOT}/meta.json`) return Response.json({ lastPollAt, lastRecord: null });
    if (url.pathname.startsWith(LOG + "/") && init?.method === "PUT") {
      puts.push({ path: url.pathname, body: JSON.parse(String(init.body)) });
      return Response.json({});
    }
    return Response.json(null);
  };
  return { puts, impl: impl as typeof fetch };
}

async function at(now: number, run: () => Promise<Response>, lastPollAt: number = now) {
  const originalNow = Date.now, originalFetch = globalThis.fetch;
  const history = fakeHistory(now, lastPollAt);
  Date.now = () => now;
  globalThis.fetch = history.impl;
  try { return { response: await run(), history }; }
  finally { Date.now = originalNow; globalThis.fetch = originalFetch; }
}

test("valid forecast uses meta freshness and logs once per five-minute bucket", async () => {
  const { response, history } = await at(noon, async () => {
    const first = await GET();
    await GET();
    return first;
  });
  const body = await response.json() as { ok: boolean; forecast: number; persistence: number; targetTime: number; version: string };
  const target = lastMinute(noon) + 120 * minute;
  assert.equal(response.status, 200);
  assert.equal(body.ok, true);
  assert.ok(Math.abs(body.forecast - 6.370961913614996) < 1e-9);
  assert.equal(body.persistence, 5.8);
  assert.equal(body.targetTime, target);
  assert.equal(body.version, "do-2h-v1.1-feb2026");
  assert.equal(new Set(history.puts.map(({ path }) => path)).size, 1);
  assert.deepEqual(history.puts[0].body, {
    createdAt: noon, targetTime: target, forecast: body.forecast,
    persistence: 5.8, modelVersion: "do-2h-v1.1-feb2026", horizonMinutes: 120,
  });
});

test("prediction route accepts horizon query param and rejects invalid horizons", async () => {
  const { response } = await at(noon, () => GET(new Request("http://localhost/api/prediction?horizon=60")));
  assert.equal(response.status, 200);
  const body = await response.json() as { ok: boolean; horizonMinutes: number; targetTime: number };
  assert.equal(body.ok, true);
  assert.equal(body.horizonMinutes, 60);
  assert.equal(body.targetTime, lastMinute(noon) + 60 * minute);

  const bad = await GET(new Request("http://localhost/api/prediction?horizon=45"));
  assert.equal(bad.status, 400);
});

test("stale meta poll refuses a forecast", async () => {
  const { response, history } = await at(noon, GET, noon - 4 * minute);
  const body = await response.json() as { ok: boolean; reason: string };
  assert.equal(body.ok, false);
  assert.match(body.reason, /not updated recently/);
  assert.equal(history.puts.length, 0);
});

test("logging stops at 13:55 even though the model is valid until 14:00", async () => {
  const before = await at(Date.UTC(2026, 11, 15, 5, 54), GET);
  assert.equal((await before.response.json() as { ok: boolean }).ok, true);
  assert.equal(before.history.puts.length, 1);
  const after = await at(Date.UTC(2026, 11, 15, 5, 55), GET);
  assert.equal((await after.response.json() as { ok: boolean }).ok, true);
  assert.equal(after.history.puts.length, 0);
});

test("no forecast outside the validated window", async () => {
  const { response, history } = await at(Date.UTC(2026, 11, 15, 0, 0), GET);
  const body = await response.json() as { ok: boolean; reason: string };
  assert.equal(body.ok, false);
  assert.match(body.reason, /9:00–14:00/);
  assert.equal(history.puts.length, 0);
});

test("prediction route still forecasts when turbidity and TDS are null", async () => {
  const originalNow = Date.now, originalFetch = globalThis.fetch;
  const t = lastMinute(noon);
  const snapshots = Object.fromEntries(Array.from({ length: 21 }, (_, i) => [
    String(i + 1).padStart(19, "0"),
    { capturedAt: t - i * minute, reading: { ph: 7.6, do: 5.8, tds: null, tur: null, temp: 26.4 } },
  ]));
  Date.now = () => noon;
  globalThis.fetch = (async (input: string | URL) => {
    const url = new URL(String(input));
    if (url.pathname === SNAPSHOTS) return Response.json(snapshots);
    if (url.pathname === `${ROOT}/meta.json`) return Response.json({ lastPollAt: noon, lastRecord: null });
    return Response.json({});
  }) as typeof fetch;
  try {
    const response = await GET();
    const body = await response.json() as { ok: boolean; forecast: number; persistence: number };
    assert.equal(response.status, 200);
    assert.equal(body.ok, true);
    assert.equal(body.persistence, 5.8);
    assert.ok(Number.isFinite(body.forecast));
  } finally {
    Date.now = originalNow;
    globalThis.fetch = originalFetch;
  }
});
