import test from "node:test";
import assert from "node:assert/strict";
import { FirebaseHistoryStore } from "../lib/firebase-history-store.ts";
import { COLLECTION_INTERVAL_MS as STEP, STATION_DWELL_MS } from "../lib/station-history.ts";

const ORIGIN = "https://sampaloclake-water-quality-dss-default-rtdb.asia-southeast1.firebasedatabase.app";
const water = { do: 5, ph: 7, temp: 27, tur: 10, tds: null };
const place = { latitude: 14.078, longitude: 121.333 };
const nearby = { ...place, latitude: 14.07802 };

function fakeFetch() {
  const nodes = new Map<string, unknown>();
  const impl = async (input: string | URL, init?: RequestInit): Promise<Response> => {
    const url = new URL(String(input));
    const path = url.pathname;
    const method = init?.method ?? "GET";
    assert.equal(url.searchParams.get("auth"), "secret");
    if (path.endsWith("snapshots.json") && method === "GET") {
      assert.equal(url.searchParams.get("orderBy"), '"$key"');
      const prefix = path.slice(0, -"snapshots.json".length) + "snapshots/";
      const keys = [...nodes.keys()].filter((key) => key.startsWith(prefix))
        .map((key) => key.slice(prefix.length, -".json".length)).sort();
      const limit = Number(url.searchParams.get("limitToLast") ?? keys.length);
      const endAt = url.searchParams.get("endAt");
      if (endAt !== null) assert.match(endAt, /^"\d+"$/);
      const selected = keys.filter((key) => !endAt || key <= endAt.replace(/^"|"$/g, "")).slice(-limit);
      return Response.json(Object.fromEntries(selected.map((key) => [key, nodes.get(prefix + key + ".json")])));
    }
    if (method === "PATCH") {
      nodes.set(path, { ...(nodes.get(path) as object ?? {}), ...JSON.parse(String(init?.body)) });
      return Response.json({});
    }
    if (method === "PUT") {
      nodes.set(path, JSON.parse(String(init?.body)));
      return Response.json({});
    }
    const value = nodes.has(path) ? nodes.get(path) : null;
    return Response.json(value);
  };
  return { impl: impl as typeof fetch, nodes };
}

function store(impl: typeof fetch) {
  return new FirebaseHistoryStore(new URL(ORIGIN), "secret", impl, "arduinoproject-7c8cf-default-rtdb.firebaseio.com");
}

test("capture writes snapshots into the device namespace and history reads them back", async () => {
  const { impl, nodes } = fakeFetch();
  const s = store(impl);
  await s.capture(water, null, 0);
  await s.capture({ ...water, do: 6 }, null, STEP);
  const history = await s.history("all", null, STEP);
  assert.deepEqual(history.entries.map((entry) => entry.reading.do), [6, 5]);
  assert.ok([...nodes.keys()].every((key) => key.includes("/History/arduinoproject-7c8cf-default-rtdb-firebaseio-com/")));
  assert.equal((await s.overview(STEP)).collection.status, "collecting");
});

test("capture saves only changed readings", async () => {
  const { impl } = fakeFetch();
  const s = store(impl);
  await s.capture(water, null, 0);
  await s.capture(water, null, STEP);
  const entries = [];
  for await (const entry of s.readingsForExport("all", false)) entries.push(entry);
  assert.equal(entries.length, 1);
});

test("GPS dwell assigns a station after continuous observations", async () => {
  const { impl } = fakeFetch();
  const s = store(impl);
  await s.capture(water, place, 0);
  for (let now = STEP; now <= STEP + STATION_DWELL_MS; now += STEP) await s.capture(water, nearby, now);
  const overview = await s.overview(STEP + STATION_DWELL_MS);
  assert.deepEqual(overview.stations.map(({ id }) => id), [1]);
  assert.equal(overview.collection.stationId, 1);
});

test("history pages through every matching snapshot", async () => {
  const { impl } = fakeFetch();
  const s = store(impl);
  for (let i = 0; i < 25; i++) await s.capture({ ...water, do: i % 10 }, null, i * STEP);
  const first = await s.history("all", null, 24 * STEP);
  assert.equal(first.entries.length, 10);
  assert.ok(first.nextCursor !== null);
  const second = await s.history("all", first.nextCursor, 24 * STEP);
  assert.equal(second.entries.length, 10);
  const third = await s.history("all", second.nextCursor, 24 * STEP);
  assert.equal(third.entries.length, 5);
  assert.equal(third.nextCursor, null);
});

test("readingsForExport does not skip snapshots across 500-row batch boundaries", async () => {
  const { impl } = fakeFetch();
  const s = store(impl);
  for (let i = 0; i < 505; i++) await s.capture({ ...water, do: i % 10 }, null, i * STEP);
  const exported: number[] = [];
  for await (const entry of s.readingsForExport("all", false)) exported.push(entry.id);
  assert.equal(exported.length, 505);
  assert.equal(exported[0], 505);
  assert.equal(exported.at(-1), 1);
});

test("history and export apply the requested time range", async () => {
  const { impl } = fakeFetch();
  const s = store(impl);
  const day = 86_400_000;
  for (let i = 0; i < 5; i++) await s.capture({ ...water, do: i }, null, i * day);
  const range = { from: day, to: 3 * day + 1 };
  const history = await s.history("all", null, 4 * day, true, range);
  assert.deepEqual(history.entries.map((entry) => entry.reading.do), [3, 2, 1]);
  const exported: (number | null)[] = [];
  for await (const entry of s.readingsForExport("all", false, range)) exported.push(entry.reading.do);
  assert.deepEqual(exported, [3, 2, 1]);
});

test("station assignment on one store instance does not leak into another store", async () => {
  const first = fakeFetch();
  const s1 = store(first.impl);
  await s1.capture(water, place, 0);
  for (let now = STEP; now <= STEP + STATION_DWELL_MS; now += STEP) await s1.capture(water, nearby, now);
  assert.equal((await s1.overview(STEP + STATION_DWELL_MS)).stations.length, 1);

  const second = fakeFetch();
  const s2 = store(second.impl);
  assert.equal((await s2.overview(STEP)).stations.length, 0);
});
