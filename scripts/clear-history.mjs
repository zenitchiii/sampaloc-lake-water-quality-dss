import { resolve } from "node:path";

const device = process.env.FIREBASE_DATABASE_URL?.trim();
const origin = process.env.HISTORY_FIREBASE_URL?.trim();
const secret = process.env.HISTORY_FIREBASE_SECRET?.trim();
if (!device || !origin || !secret) {
  throw new Error("Set FIREBASE_DATABASE_URL, HISTORY_FIREBASE_URL and HISTORY_FIREBASE_SECRET first.");
}

const namespace = new URL(device).hostname.replace(/[^a-zA-Z0-9-]/g, "-");
const url = new URL(`/LSPU_WATER_QUALITY/History/${namespace}/snapshots.json`, origin);
url.searchParams.set("auth", secret);

const current = await fetch(url, { cache: "no-store" });
if (!current.ok) throw new Error(`Could not read history snapshots: ${current.status}`);
const snapshots = await current.json();
console.log(`Snapshots found: ${snapshots === null ? 0 : Object.keys(snapshots).length}`);
if (process.argv.includes("--dry-run")) process.exit(0);

const removed = await fetch(url, { method: "DELETE" });
if (!removed.ok) throw new Error(`Could not delete history snapshots: ${removed.status}`);
console.log("History snapshots deleted. Collector state was left in place.");
