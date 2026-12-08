import { createClient } from "@libsql/client";

const device = process.env.FIREBASE_DATABASE_URL?.trim();
if (!device) {
  throw new Error("Set FIREBASE_DATABASE_URL first.");
}
const namespace = new URL(device).hostname.replace(/[^a-zA-Z0-9-]/g, "-");
const dryRun = process.argv.includes("--dry-run");

const tursoUrl = process.env.TURSO_DATABASE_URL?.trim();
if (tursoUrl) {
  const client = createClient({
    url: tursoUrl,
    authToken: process.env.TURSO_AUTH_TOKEN?.trim() || undefined,
  });
  try {
    const snapRes = await client.execute({
      sql: "SELECT COUNT(*) AS n FROM snapshots WHERE device_ns = ?",
      args: [namespace],
    });
    const rollupRes = await client.execute({
      sql: "SELECT COUNT(*) AS n FROM daily_rollups WHERE device_ns = ?",
      args: [namespace],
    });
    const forecastRes = await client.execute({
      sql: "SELECT COUNT(*) AS n FROM forecast_log WHERE device_ns = ?",
      args: [namespace],
    });
    console.log(
      `Turso snapshots found: ${snapRes.rows[0]?.n ?? 0} | daily_rollups: ${rollupRes.rows[0]?.n ?? 0} | forecast_log: ${forecastRes.rows[0]?.n ?? 0}`,
    );
    if (dryRun) process.exit(0);

    await client.batch(
      [
        { sql: "DELETE FROM snapshots WHERE device_ns = ?", args: [namespace] },
        { sql: "DELETE FROM daily_rollups WHERE device_ns = ?", args: [namespace] },
        { sql: "DELETE FROM forecast_log WHERE device_ns = ?", args: [namespace] },
      ],
      "write",
    );
    console.log("Turso snapshots, daily rollups, and forecast log cleared. Collector state was left in place.");
  } finally {
    client.close();
  }
  process.exit(0);
}

const origin = process.env.HISTORY_FIREBASE_URL?.trim();
const secret = process.env.HISTORY_FIREBASE_SECRET?.trim();
if (!origin || !secret) {
  throw new Error("Set TURSO_DATABASE_URL (+ TURSO_AUTH_TOKEN) or HISTORY_FIREBASE_URL and HISTORY_FIREBASE_SECRET.");
}

const url = new URL(`/LSPU_WATER_QUALITY/History/${namespace}/snapshots.json`, origin);
url.searchParams.set("auth", secret);

const current = await fetch(url, { cache: "no-store" });
if (!current.ok) throw new Error(`Could not read history snapshots: ${current.status}`);
const snapshots = await current.json();
console.log(`Firebase snapshots found: ${snapshots === null ? 0 : Object.keys(snapshots).length}`);
if (dryRun) process.exit(0);

const removed = await fetch(url, { method: "DELETE" });
if (!removed.ok) throw new Error(`Could not delete history snapshots: ${removed.status}`);
console.log("Firebase history snapshots deleted. Collector state was left in place.");
