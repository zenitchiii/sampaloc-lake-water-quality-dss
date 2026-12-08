import { forecastDO, parseForecastHorizon, type Sample } from "../../../lib/do-forecast.ts";
import type { ForecastLogEntry } from "../../../lib/history-store.ts";
import { PHT_OFFSET_MS } from "../../../lib/pht-time.ts";
import { historyStore } from "../../../lib/station-collector.ts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" };
const WINDOW_MS = 35 * 60_000;
const LOG_END_MINUTES = 13 * 60 + 55; // last logged 2h forecast is verifiable by 16:00

function inLogWindow(now: number): boolean {
  const day = new Date(now + PHT_OFFSET_MS); // Asia/Manila, no DST
  return day.getUTCFullYear() === 2026 && day.getUTCMonth() === 11 &&
    day.getUTCDate() >= 15 && day.getUTCDate() <= 17 &&
    day.getUTCHours() * 60 + day.getUTCMinutes() < LOG_END_MINUTES;
}

export async function GET(request?: Request) {
  const rawHorizon = request ? new URL(request.url).searchParams.get("horizon") : null;
  const horizon = parseForecastHorizon(rawHorizon);
  if (horizon === null) {
    return Response.json({ ok: false, reason: "Invalid forecast horizon. Use 30, 60, 120, or 180." }, { status: 400, headers });
  }

  try {
    const store = historyStore();
    if (!store) return Response.json({ ok: false, reason: "History is unconfigured." }, { status: 503, headers });

    const now = Date.now();
    const [rows, overview] = await Promise.all([
      store.recentReadings(now - WINDOW_MS, now),
      store.overview(now, false),
    ]);
    const lastPollAt = overview.collection.lastPollAt;
    if (lastPollAt === null)
      return Response.json({ ok: false, reason: "Collector has not updated recently; no forecast." }, { headers });

    const samples: Sample[] = [];
    for (const { t, reading } of rows) {
      const { ph, do: oxygen, tds, tur, temp } = reading;
      if (ph === null || oxygen === null || tds === null || tur === null || temp === null) continue;
      samples.push({ t, pH: ph, DO: oxygen, TDS: tds, NTU: tur, Temp: temp });
    }

    const result = forecastDO(samples, now, { lastPollAt, horizon });
    if (result.ok && inLogWindow(now)) {
      const entry: ForecastLogEntry = {
        createdAt: now, targetTime: result.targetTime, forecast: result.forecast,
        persistence: result.persistence, modelVersion: result.version, horizonMinutes: result.horizonMinutes,
      };
      try { await store.logForecastIfAbsent(entry); } catch { /* logging must not fail the forecast */ }
    }
    return Response.json(result, { headers });
  } catch {
    return Response.json({ ok: false, reason: "History unavailable." }, { status: 503, headers });
  }
}
