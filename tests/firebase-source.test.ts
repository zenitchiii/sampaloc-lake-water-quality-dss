import test from "node:test";
import assert from "node:assert/strict";
import { configuredHistoryFirebase, firebaseRequest, historyAuth } from "../lib/firebase-source.ts";

const ORIGIN = "https://sampaloclake-water-quality-dss-default-rtdb.asia-southeast1.firebasedatabase.app";

test("history URL accepts Firebase Realtime Database origins only", () => {
  const original = process.env.HISTORY_FIREBASE_URL;
  try {
    process.env.HISTORY_FIREBASE_URL = ORIGIN;
    assert.equal(configuredHistoryFirebase()?.toString(), ORIGIN + "/");
    for (const bad of [
      "http://sampaloclake-water-quality-dss-default-rtdb.asia-southeast1.firebasedatabase.app",
      "https://example.com",
      ORIGIN + "/extra",
      ORIGIN.replace("https://", "https://user:pass@"),
    ]) {
      process.env.HISTORY_FIREBASE_URL = bad;
      assert.throws(() => configuredHistoryFirebase(), /FIREBASE/);
    }
    delete process.env.HISTORY_FIREBASE_URL;
    assert.equal(configuredHistoryFirebase(), null);
  } finally {
    if (original === undefined) delete process.env.HISTORY_FIREBASE_URL;
    else process.env.HISTORY_FIREBASE_URL = original;
  }
});

test("firebase request reports the HTTP status when Firebase rejects it", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response("denied", { status: 401 });
  try {
    await assert.rejects(() => firebaseRequest(new URL(ORIGIN + "/.json"), "s3cret"), /401/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("history auth reads the server-only secret", () => {
  const original = process.env.HISTORY_FIREBASE_SECRET;
  try {
    delete process.env.HISTORY_FIREBASE_SECRET;
    assert.equal(historyAuth(), null);
    process.env.HISTORY_FIREBASE_SECRET = " secret ";
    assert.equal(historyAuth(), "secret");
  } finally {
    if (original === undefined) delete process.env.HISTORY_FIREBASE_SECRET;
    else process.env.HISTORY_FIREBASE_SECRET = original;
  }
});

test("firebase request sends auth and parses the JSON response", async () => {
  const originalFetch = globalThis.fetch;
  const seen: { value: { url: string; method: string; body?: string } | null } = { value: null };
  globalThis.fetch = async (input, init) => {
    seen.value = { url: String(input), method: init?.method ?? "GET", body: init?.body as string | undefined };
    return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { "content-type": "application/json" } });
  };
  try {
    const result = await firebaseRequest(new URL(ORIGIN + "/LSPU_WATER_QUALITY/History.json"), "s3cret", "PATCH", { a: 1 });
    assert.deepEqual(result, { ok: true });
    assert.equal(seen.value?.method, "PATCH");
    assert.equal(seen.value?.body, '{"a":1}');
    assert.equal(new URL(seen.value!.url).searchParams.get("auth"), "s3cret");
  } finally {
    globalThis.fetch = originalFetch;
  }
});
