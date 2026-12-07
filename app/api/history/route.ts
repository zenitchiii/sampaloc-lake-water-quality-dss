import { gpsTrackingEnabled } from "../../../lib/firebase-source.ts";
import { historyStore } from "../../../lib/station-collector.ts";
import { parseHistoryRange, parseStationFilter, positiveId } from "../../../lib/station-history.ts";

export const runtime = "nodejs";
const headers = { "Cache-Control": "no-store" };

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const station = parseStationFilter(params.get("station"));
  const before = params.get("before");
  const cursor = before !== null ? positiveId(before) : null;
  const { range, invalid } = parseHistoryRange(params);
  if (station === null || invalid || (before !== null && cursor === null)) {
    return Response.json({ error: "Invalid history filter." }, { status: 400, headers });
  }
  try {
    const store = historyStore();
    if (!store) return Response.json({ error: "Firebase history is unconfigured." }, { status: 503, headers });
    const now = Date.now();
    const includeLocations = gpsTrackingEnabled();
    if (params.get("summary") === "1") {
      return Response.json(await store.overview(now, includeLocations), { headers });
    }
    const wantPeriodSummary = params.get("includeSummary") === "1";
    const [page, periodSummary] = await Promise.all([
      store.history(station, cursor, now, includeLocations, range),
      wantPeriodSummary ? store.periodSummary(station, range) : Promise.resolve(undefined),
    ]);
    return Response.json(periodSummary ? { ...page, periodSummary } : page, { headers });
  } catch {
    return Response.json({ error: "History unavailable." }, { status: 503, headers });
  }
}
