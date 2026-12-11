import { parseForecastHorizon } from "../../../../../lib/do-forecast.ts";
import { buildVerificationWorkbook, computeVerification } from "../../../../../lib/prediction-verify.ts";
import { historyStore } from "../../../../../lib/station-collector.ts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request?: Request) {
  const rawHorizon = request ? new URL(request.url).searchParams.get("horizon") : null;
  const horizon = parseForecastHorizon(rawHorizon);
  if (horizon === null) {
    return Response.json({ error: "Invalid forecast horizon. Use 30, 60, 120, or 180." }, { status: 400 });
  }

  try {
    const store = historyStore();
    if (!store) return Response.json({ error: "History is unconfigured." }, { status: 503 });
    const data = await computeVerification(store, horizon);
    const { buffer, filename } = await buildVerificationWorkbook(data);
    return new Response(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return Response.json({ error: "Verification export failed." }, { status: 503 });
  }
}
