import { DatabaseSync } from "node:sqlite";
import { existsSync } from "node:fs";
import { resolve } from "node:path";

const dryRun = process.argv.includes("--dry-run");
const device = process.env.FIREBASE_DATABASE_URL?.trim();
const origin = process.env.HISTORY_FIREBASE_URL?.trim();
const secret = process.env.HISTORY_FIREBASE_SECRET?.trim();
if (!device || !origin || !secret) {
  throw new Error("Set FIREBASE_DATABASE_URL, HISTORY_FIREBASE_URL and HISTORY_FIREBASE_SECRET first.");
}

const hostname = new URL(device).hostname;
const namespace = hostname.replace(/[^a-zA-Z0-9-]/g, "-");
const file = resolve(".data", hostname + ".sqlite");
if (!existsSync(file)) throw new Error(`Local history file not found: ${file}`);

const db = new DatabaseSync(file, { readOnly: true });
const rows = db.prepare("SELECT id, capturedAt, gpsObservedAt, stationId, latitude, longitude, gpsStatus, reading FROM readings ORDER BY id").all();
db.close();

const key = (id) => String(id).padStart(19, "0");
let written = 0, skipped = 0;
for (const row of rows) {
  const url = new URL(`/LSPU_WATER_QUALITY/History/${namespace}/snapshots/${key(row.id)}.json`, origin);
  url.searchParams.set("auth", secret);
  if (!dryRun) {
    const existing = await fetch(url, { cache: "no-store" });
    if (!existing.ok) throw new Error(`Could not check snapshot ${row.id}.`);
    if ((await existing.json()) !== null) {
      skipped += 1;
      continue;
    }
  }
  const snapshot = {
    capturedAt: row.capturedAt,
    gpsObservedAt: row.gpsObservedAt,
    stationId: row.stationId,
    latitude: row.latitude,
    longitude: row.longitude,
    gpsStatus: row.gpsStatus,
    reading: JSON.parse(row.reading),
  };
  if (!dryRun) {
    const response = await fetch(url, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(snapshot),
    });
    if (!response.ok) throw new Error(`Could not write snapshot ${row.id}.`);
  }
  written += 1;
}

console.log(`${dryRun ? "Dry run" : "Migrated"}: ${written} snapshot(s) would be written, ${skipped} skipped, ${rows.length} found locally.`);
