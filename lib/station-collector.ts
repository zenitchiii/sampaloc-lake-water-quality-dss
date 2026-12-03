import { parseFirebaseCoordinates, parseFirebaseReading } from "./firebase-reading.ts";
import { configuredFirebase, configuredHistoryFirebase, fetchDeviceData, gpsTrackingEnabled, historyAuth } from "./firebase-source.ts";
import { FirebaseHistoryStore } from "./firebase-history-store.ts";
import { COLLECTION_INTERVAL_MS } from "./station-history.ts";

const runtime = globalThis as typeof globalThis & { stationCollectorRunning?: boolean };

export function historyStore(): FirebaseHistoryStore | null {
  const device = configuredFirebase();
  const origin = configuredHistoryFirebase();
  const secret = historyAuth();
  if (!device || !origin || !secret) return null;
  return new FirebaseHistoryStore(origin, secret, fetch, device.hostname);
}

export function startStationCollector() {
  if (runtime.stationCollectorRunning) return;

  let endpoint: URL | null;
  try {
    endpoint = configuredFirebase();
  } catch {
    console.error("Sensor collection requires a valid FIREBASE_DATABASE_URL.");
    return;
  }
  if (!endpoint) return;

  let store: FirebaseHistoryStore | null;
  try {
    store = historyStore();
  } catch {
    console.error("Sensor collection requires a valid HISTORY_FIREBASE_URL.");
    return;
  }
  if (!store) {
    console.error("Sensor history requires HISTORY_FIREBASE_URL and HISTORY_FIREBASE_SECRET.");
    return;
  }
  const history = store;

  runtime.stationCollectorRunning = true;
  let failed = false;
  const collect = async () => {
    try {
      const data = await fetchDeviceData(endpoint);
      const sample = parseFirebaseReading(data);
      if (sample.status === "ready") {
        const coordinates = gpsTrackingEnabled() ? parseFirebaseCoordinates(data) : null;
        await history.capture(sample.reading, coordinates, Date.now());
      }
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
