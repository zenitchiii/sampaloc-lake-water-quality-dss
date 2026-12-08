import { FORECAST_HORIZONS, forecastDO, type Sample } from "./do-forecast.ts";
import { parseFirebaseCoordinates, parseFirebaseReading } from "./firebase-reading.ts";
import { configuredFirebase, configuredHistoryFirebase, fetchDeviceData, gpsTrackingEnabled, historyAuth } from "./firebase-source.ts";
import { FirebaseHistoryStore } from "./firebase-history-store.ts";
import type { HistoryStore } from "./history-store.ts";
import { PHT_OFFSET_MS } from "./pht-time.ts";
import { TursoHistoryStore } from "./turso-history-store.ts";
import { COLLECTION_INTERVAL_MS } from "./station-history.ts";

const runtime = globalThis as typeof globalThis & {
  stationCollectorRunning?: boolean;
  tursoStore?: { key: string; store: TursoHistoryStore };
};

export function configuredTursoUrl(env: NodeJS.ProcessEnv = process.env): string | null {
  const raw = env.TURSO_DATABASE_URL?.trim();
  if (!raw) return null;
  if (/^(:memory:|(libsql|https?|file):)/i.test(raw)) return raw;
  throw new Error("TURSO_DATABASE_URL must use libsql:, https:, or file:.");
}

export function historyStore(): HistoryStore | null {
  const device = configuredFirebase();
  if (!device) return null;

  const tursoUrl = configuredTursoUrl();
  if (tursoUrl) {
    const token = process.env.TURSO_AUTH_TOKEN?.trim() || undefined;
    const cacheKey = `${tursoUrl}::${device.hostname}`;
    if (runtime.tursoStore?.key !== cacheKey) {
      runtime.tursoStore = { key: cacheKey, store: new TursoHistoryStore(tursoUrl, token, device.hostname) };
    }
    return runtime.tursoStore.store;
  }

  const origin = configuredHistoryFirebase();
  const secret = historyAuth();
  if (!origin || !secret) return null;
  return new FirebaseHistoryStore(origin, secret, fetch, device.hostname);
}

export type CollectResult =
  | { ok: true; status: "captured" | "not-ready"; readingStatus: string; capturedAt: number }
  | { ok: false; reason: string };

const FORECAST_WINDOW_MS = 35 * 60_000;

async function logScheduledForecasts(store: HistoryStore, now: number): Promise<void> {
  const pht = new Date(now + PHT_OFFSET_MS);
  const hour = pht.getUTCHours() + pht.getUTCMinutes() / 60;
  if (hour < 9 || hour > 15.5) return;

  const rows = await store.recentReadings(now - FORECAST_WINDOW_MS, now);
  const samples: Sample[] = [];
  for (const { t, reading } of rows) {
    const { ph, do: oxygen, tds, tur, temp } = reading;
    if (ph === null || oxygen === null || tds === null || tur === null || temp === null) continue;
    samples.push({ t, pH: ph, DO: oxygen, TDS: tds, NTU: tur, Temp: temp });
  }
  if (!samples.length) return;

  for (const horizon of FORECAST_HORIZONS) {
    if (horizon === 120 && pht.getUTCHours() * 60 + pht.getUTCMinutes() >= 13 * 60 + 55) continue;
    const result = forecastDO(samples, now, { lastPollAt: now, horizon });
    if (!result.ok) continue;
    await store.logForecastIfAbsent({
      createdAt: now,
      targetTime: result.targetTime,
      forecast: result.forecast,
      persistence: result.persistence,
      modelVersion: result.version,
      horizonMinutes: result.horizonMinutes,
    });
  }
}

export async function collectOnce(now = Date.now()): Promise<CollectResult> {
  const endpoint = configuredFirebase();
  if (!endpoint) return { ok: false, reason: "FIREBASE_DATABASE_URL is not configured." };
  const store = historyStore();
  if (!store) return { ok: false, reason: "History store is not configured." };

  const data = await fetchDeviceData(endpoint);
  const sample = parseFirebaseReading(data);
  if (sample.status === "ready") {
    const coordinates = gpsTrackingEnabled() ? parseFirebaseCoordinates(data) : null;
    await store.capture(sample.reading, coordinates, now);
    try { await logScheduledForecasts(store, now); } catch { /* forecast logging must not fail capture */ }
    return { ok: true, status: "captured", readingStatus: sample.status, capturedAt: now };
  }
  return { ok: true, status: "not-ready", readingStatus: sample.status, capturedAt: now };
}

export function startStationCollector() {
  if (runtime.stationCollectorRunning || process.env.VERCEL === "1") return;

  let endpoint: URL | null;
  try {
    endpoint = configuredFirebase();
  } catch {
    console.error("Sensor collection requires a valid FIREBASE_DATABASE_URL.");
    return;
  }
  if (!endpoint) return;

  let store: HistoryStore | null;
  try {
    store = historyStore();
  } catch (error) {
    console.error("Sensor collection history store configuration error.", error);
    return;
  }
  if (!store) {
    console.error("Sensor history requires TURSO_DATABASE_URL (recommended) or HISTORY_FIREBASE_URL and HISTORY_FIREBASE_SECRET.");
    return;
  }

  runtime.stationCollectorRunning = true;
  let failed = false;
  const collect = async () => {
    try {
      await collectOnce(Date.now());
      failed = false;
    } catch (error) {
      if (!failed) console.error("Sensor collection will retry after a failed read or save.", error);
      failed = true;
    } finally {
      setTimeout(collect, COLLECTION_INTERVAL_MS).unref();
    }
  };
  void collect();
}
