import assert from "node:assert/strict";
import test from "node:test";
import { POST } from "../app/api/collect/route.ts";
import { collectionGapMs, CRON_COLLECTION_GAP_MS, MAX_COLLECTION_GAP_MS } from "../lib/station-history.ts";

test("collect route returns 503 when COLLECTOR_SECRET is unset and 401 when unauthorized", async () => {
  const prevSecret = process.env.COLLECTOR_SECRET;
  try {
    delete process.env.COLLECTOR_SECRET;
    const unconfigured = await POST(new Request("http://localhost/api/collect", { method: "POST" }));
    assert.equal(unconfigured.status, 503);

    process.env.COLLECTOR_SECRET = "super-secret-token";
    const missing = await POST(new Request("http://localhost/api/collect", { method: "POST" }));
    assert.equal(missing.status, 401);

    const wrong = await POST(
      new Request("http://localhost/api/collect", {
        method: "POST",
        headers: { Authorization: "Bearer wrong-token" },
      }),
    );
    assert.equal(wrong.status, 401);
  } finally {
    if (prevSecret === undefined) delete process.env.COLLECTOR_SECRET;
    else process.env.COLLECTOR_SECRET = prevSecret;
  }
});

test("collect route runs one capture cycle into Turso when authorized", async () => {
  const prevEnv = {
    COLLECTOR_SECRET: process.env.COLLECTOR_SECRET,
    FIREBASE_DATABASE_URL: process.env.FIREBASE_DATABASE_URL,
    TURSO_DATABASE_URL: process.env.TURSO_DATABASE_URL,
  };
  const originalFetch = globalThis.fetch;
  try {
    process.env.COLLECTOR_SECRET = "test-cron-secret";
    process.env.FIREBASE_DATABASE_URL = "https://arduinoproject-7c8cf-default-rtdb.firebaseio.com";
    process.env.TURSO_DATABASE_URL = ":memory:";

    globalThis.fetch = (async () =>
      Response.json({
        An_Val0: "7.85",
        An_Val1: "6.40",
        An_Raw2: "120",
        An_Val3: "12",
        DS18_TempC: "27.1",
      })) as unknown as typeof fetch;

    const res = await POST(
      new Request("http://localhost/api/collect", {
        method: "POST",
        headers: { Authorization: "Bearer test-cron-secret" },
      }),
    );
    assert.equal(res.status, 200);
    const body = (await res.json()) as { ok: boolean; status: string };
    assert.equal(body.ok, true);
    assert.equal(body.status, "captured");
  } finally {
    globalThis.fetch = originalFetch;
    for (const [k, v] of Object.entries(prevEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});

test("collectionGapMs uses 150s on Vercel / cron mode and 45s on persistent hosts", () => {
  assert.equal(collectionGapMs({} as NodeJS.ProcessEnv), MAX_COLLECTION_GAP_MS);
  assert.equal(collectionGapMs({ VERCEL: "1" } as unknown as NodeJS.ProcessEnv), CRON_COLLECTION_GAP_MS);
  assert.equal(collectionGapMs({ COLLECTOR_CRON_MODE: "1" } as unknown as NodeJS.ProcessEnv), CRON_COLLECTION_GAP_MS);
});
