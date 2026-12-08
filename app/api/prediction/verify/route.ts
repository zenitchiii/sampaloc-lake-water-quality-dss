import { parseForecastHorizon, type ForecastHorizon } from "../../../../lib/do-forecast.ts";
import { scoreForecasts, type Score } from "../../../../lib/forecast-score.ts";
import { phtDayString } from "../../../../lib/pht-time.ts";
import { historyStore } from "../../../../lib/station-collector.ts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" };
const MAX_GAP_MS = 10 * 60_000;
const MAX_POINTS = 60;

export type VerifiedForecastPoint = {
  createdAt: number;
  targetTime: number;
  day: string;
  forecast: number;
  persistence: number;
  actual: number;
  error: number;
};

export type VerificationResponse =
  | {
      ok: true;
      horizonMinutes: ForecastHorizon;
      pendingCount: number;
      unscoredCount: number;
      points: VerifiedForecastPoint[];
      score: Score;
    }
  | { ok: false; reason: string };

export async function GET(request?: Request) {
  const rawHorizon = request ? new URL(request.url).searchParams.get("horizon") : null;
  const horizon = parseForecastHorizon(rawHorizon);
  if (horizon === null) {
    return Response.json(
      { ok: false, reason: "Invalid forecast horizon. Use 30, 60, 120, or 180." } satisfies VerificationResponse,
      { status: 400, headers },
    );
  }

  try {
    const store = historyStore();
    if (!store) {
      return Response.json({ ok: false, reason: "History is unconfigured." } satisfies VerificationResponse, {
        status: 503,
        headers,
      });
    }

    const now = Date.now();
    const allLogged = await store.forecastLog();
    const logged = allLogged.filter((entry) => (entry.horizonMinutes ?? 120) === horizon);
    const due = logged.filter((entry) => entry.targetTime <= now);
    const pendingCount = logged.length - due.length;

    if (due.length === 0) {
      return Response.json(
        {
          ok: true,
          horizonMinutes: horizon,
          pendingCount,
          unscoredCount: 0,
          points: [],
          score: scoreForecasts([]).pooled,
        } satisfies VerificationResponse,
        { headers },
      );
    }

    const minTarget = due.reduce((min, e) => Math.min(min, e.targetTime), due[0].targetTime);
    const maxTarget = due.reduce((max, e) => Math.max(max, e.targetTime), due[0].targetTime);
    const readings: { t: number; do: number }[] = [];
    for await (const entry of store.readingsForExport("all", false, {
      from: minTarget - MAX_GAP_MS,
      to: maxTarget + MAX_GAP_MS + 1,
    })) {
      if (entry.reading.do !== null && Number.isFinite(entry.reading.do)) {
        readings.push({ t: entry.capturedAt, do: entry.reading.do });
      }
    }
    readings.sort((a, b) => a.t - b.t);

    const matched: VerifiedForecastPoint[] = [];
    let unscoredCount = 0;
    for (const entry of due) {
      let before: { t: number; do: number } | null = null;
      let after: { t: number; do: number } | null = null;
      for (const r of readings) {
        if (r.t <= entry.targetTime) before = r;
        else {
          after = r;
          break;
        }
      }
      if (!before || (before.t < entry.targetTime && (!after || after.t - before.t > MAX_GAP_MS))) {
        unscoredCount += 1;
        continue;
      }
      matched.push({
        createdAt: entry.createdAt,
        targetTime: entry.targetTime,
        day: phtDayString(entry.createdAt),
        forecast: entry.forecast,
        persistence: entry.persistence,
        actual: before.do,
        error: entry.forecast - before.do,
      });
    }

    const { pooled } = scoreForecasts(matched);
    const points = matched.slice(-MAX_POINTS);

    return Response.json(
      {
        ok: true,
        horizonMinutes: horizon,
        pendingCount,
        unscoredCount,
        points,
        score: pooled,
      } satisfies VerificationResponse,
      { headers },
    );
  } catch {
    return Response.json({ ok: false, reason: "Verification unavailable." } satisfies VerificationResponse, {
      status: 503,
      headers,
    });
  }
}
