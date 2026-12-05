import test from "node:test";
import assert from "node:assert/strict";
import { FirebaseHistoryStore } from "../lib/firebase-history-store.ts";
import { COLLECTION_INTERVAL_MS as STEP } from "../lib/station-history.ts";

const ORIGIN = "https://sampaloclake-water-quality-dss-default-rtdb.asia-southeast1.firebasedatabase.app";
const water = { do: 5, ph: 7, temp: 27, tur: 10, tds: 100 };

function fakeFetch() {
  const nodes = new Map<string, unknown>();
  const impl = async (input: string | URL, init?: RequestInit): Promise<Response> => {
    const url = new URL(String(input));
    const path = url.pathname;
    const method = init?.method ?? "GET";
    if (path.endsWith("snapshots.json") && method === "GET") {
      assert.equal(url.searchParams.get("orderBy"), '"$key"');
      const prefix = path.slice(0, -"snapshots.json".length) + "snapshots/";
      const keys = [...nodes.keys()].filter((key) => key.startsWith(prefix))
        .map((key) => key.slice(prefix.length, -".json".length)).sort();
      const limit = Number(url.searchParams.get("limitToLast") ?? keys.length);
      return Response.json(Object.fromEntries(keys.slice(-limit).map((key) => [key, nodes.get(prefix + key + ".json")])));
    }
    if (method === "PUT") {
      nodes.set(path, JSON.parse(String(init?.body)));
      return Response.json({});
    }
    if (nodes.has(path)) return Response.json(nodes.get(path));
    const prefix = path.replace(/\.json$/, "") + "/";
    const children = [...nodes.entries()].filter(([key]) => key.startsWith(prefix));
    return Response.json(children.length ? Object.fromEntries(children.map(([key, value]) => [key.slice(prefix.length, -".json".length), value])) : null);
  };
  return { impl: impl as typeof fetch, nodes };
}

function store(impl: typeof fetch) {
  return new FirebaseHistoryStore(new URL(ORIGIN), "secret", impl, "arduinoproject-7c8cf-default-rtdb.firebaseio.com");
}

test("recentReadings limits the read to the requested window and uses stored reading fields", async () => {
  const { impl } = fakeFetch();
  const s = store(impl);
  const now = 40 * STEP;
  for (let i = 0; i < 10; i++) await s.capture({ ...water, do: i + 1 }, null, (30 + i) * STEP);
  const rows = await s.recentReadings(now - 25 * 60_000, now);
  assert.equal(rows.length, 10);
  assert.deepEqual(rows[0], { t: 30 * STEP, reading: { ...water, do: 1 } });
  assert.deepEqual(rows.at(-1), { t: 39 * STEP, reading: { ...water, do: 10 } });
});

test("forecast log writes one entry per five-minute bucket and reads them back", async () => {
  const { impl, nodes } = fakeFetch();
  const s = store(impl);
  const entry = { createdAt: Date.UTC(2026, 11, 15, 1, 0), targetTime: Date.UTC(2026, 11, 15, 3, 0), forecast: 6.2, persistence: 5.9, modelVersion: "do-2h-v1-feb2026" };
  await s.logForecast(entry);
  await s.logForecast({ ...entry, forecast: 6.3 });
  const paths = [...nodes.keys()].filter((key) => key.includes("/forecast_log/"));
  assert.equal(paths.length, 1);
  await s.logForecast({ ...entry, createdAt: entry.createdAt + 5 * 60_000 });
  assert.deepEqual((await s.forecastLog()).map(({ forecast }) => forecast), [6.3, 6.2]);
});

test("logForecastIfAbsent preserves the first forecast written in a five-minute bucket", async () => {
  const { impl } = fakeFetch();
  const s = store(impl);
  const entry = { createdAt: Date.UTC(2026, 11, 15, 1, 0), targetTime: Date.UTC(2026, 11, 15, 3, 0), forecast: 6.2, persistence: 5.9, modelVersion: "do-2h-v1.1-feb2026" };
  assert.equal(await s.logForecastIfAbsent(entry), true);
  assert.equal(await s.logForecastIfAbsent({ ...entry, createdAt: entry.createdAt + 60_000, forecast: 6.8 }), false);
  assert.deepEqual((await s.forecastLog()).map(({ forecast }) => forecast), [6.2]);
});
