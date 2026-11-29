import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { parseFirebaseCoordinates, parseFirebaseReading } from "./firebase-reading.ts";
import { configuredFirebase, fetchDeviceData, gpsTrackingEnabled } from "./firebase-source.ts";
import { COLLECTION_INTERVAL_MS } from "./station-history.ts";
import { StationStore } from "./station-store.ts";

const runtime = globalThis as typeof globalThis & {
  stationStores?: Map<string, StationStore>;
  stationCollectorRunning?: boolean;
};

export function stationStore(endpoint: URL) {
  const directory = resolve(/* turbopackIgnore: true */ process.env.GPS_HISTORY_DIR?.trim() || ".data");
  const path = resolve(/* turbopackIgnore: true */ directory, endpoint.hostname + ".sqlite");
  const stores = runtime.stationStores ??= new Map();
  let store = stores.get(path);
  if (!store) {
    mkdirSync(directory, { recursive: true });
    store = new StationStore(path);
    stores.set(path, store);
  }
  return store;
}

export function startStationCollector() {
  if (runtime.stationCollectorRunning || process.env.DASHBOARD_DATA_SOURCE === "demo") return;

  let endpoint: URL | null;
  try {
    endpoint = configuredFirebase();
  } catch {
    console.error("Sensor collection requires a valid FIREBASE_DATABASE_URL.");
    return;
  }
  if (!endpoint) return;

  runtime.stationCollectorRunning = true;
  let failed = false;
  const collect = async () => {
    try {
      const data = await fetchDeviceData(endpoint);
      const sample = parseFirebaseReading(data);
      if (sample.status === "ready") {
        const coordinates = gpsTrackingEnabled() ? parseFirebaseCoordinates(data) : null;
        stationStore(endpoint).capture(sample.reading, coordinates, Date.now());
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
