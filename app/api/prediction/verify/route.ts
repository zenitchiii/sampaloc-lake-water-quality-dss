import { parseForecastHorizon } from "../../../../lib/do-forecast.ts";
import { computeVerification } from "../../../../lib/prediction-verify.ts";
import { historyStore } from "../../../../lib/station-collector.ts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" };
const MAX_POINTS = 60;

export async function GET(request?: Request) {
  const rawHorizon = request ? new URL(request.url).searchParams.get("horizon") : null;
  const horizon = parseForecastHorizon(rawHorizon);
  if (horizon === null) {
    return Response.json(
      { ok: false, reason: "Invalid forecast horizon. Use 30, 60, 120, or 180." },
      { status: 400, headers },
    );
  }

  try {
    const store = historyStore();
    if (!store) {
      return Response.json({ ok: false, reason: "History is unconfigured." }, { status: 503, headers });
    }
    const data = await computeVerification(store, horizon);
    return Response.json(
      {
        ok: true,
        horizonMinutes: data.horizonMinutes,
        pendingCount: data.pendingCount,
        unscoredCount: data.unscoredCount,
        points: data.matched.slice(-MAX_POINTS),
        score: data.score,
      },
      { headers },
    );
  } catch {
    return Response.json({ ok: false, reason: "Verification unavailable." }, { status: 503, headers });
  }
}
