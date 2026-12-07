/**
 * One-time migration from Firebase Realtime Database (#2) into Turso (libSQL).
 *
 * Requires env vars:
 *   FIREBASE_DATABASE_URL, HISTORY_FIREBASE_URL, HISTORY_FIREBASE_SECRET,
 *   TURSO_DATABASE_URL, TURSO_AUTH_TOKEN (optional for local file: URLs)
 *
 * Usage:
 *   npm run migrate:turso
 */
import { configuredFirebase, configuredHistoryFirebase, historyAuth } from "../lib/firebase-source.ts";
import { FirebaseHistoryStore } from "../lib/firebase-history-store.ts";
import { configuredTursoUrl } from "../lib/station-collector.ts";
import { TursoHistoryStore } from "../lib/turso-history-store.ts";

async function main() {
  const device = configuredFirebase();
  const fbOrigin = configuredHistoryFirebase();
  const fbSecret = historyAuth();
  const tursoUrl = configuredTursoUrl();
  if (!device || !fbOrigin || !fbSecret || !tursoUrl) {
    throw new Error(
      "Set FIREBASE_DATABASE_URL, HISTORY_FIREBASE_URL, HISTORY_FIREBASE_SECRET, and TURSO_DATABASE_URL before migrating.",
    );
  }

  const source = new FirebaseHistoryStore(fbOrigin, fbSecret, fetch, device.hostname);
  const target = new TursoHistoryStore(tursoUrl, process.env.TURSO_AUTH_TOKEN?.trim() || undefined, device.hostname);

  console.log(`Migrating snapshots from ${fbOrigin.hostname} -> ${tursoUrl} (namespace: ${device.hostname})...`);
  const entries = [];
  for await (const entry of source.readingsForExport("all", true)) {
    entries.push(entry);
  }
  // Insert oldest first so autoincrement IDs preserve chronological order
  entries.reverse();
  let migrated = 0;
  for (const entry of entries) {
    await target.importSnapshot(entry);
    migrated += 1;
    if (migrated % 250 === 0) console.log(`  Imported ${migrated}/${entries.length} snapshots...`);
  }
  console.log(`Imported ${migrated} snapshots and rebuilt daily rollups.`);

  const forecasts = await source.forecastLog();
  for (const entry of forecasts) {
    await target.logForecast(entry);
  }
  console.log(`Imported ${forecasts.length} forecast log entries.`);
  await target.close();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
