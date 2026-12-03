import { gpsTrackingEnabled } from "../../../lib/firebase-source.ts";
import { historyStore } from "../../../lib/station-collector.ts";
import { parseStationFilter, positiveId } from "../../../lib/station-history.ts";

export const runtime = "nodejs";
const headers = { "Cache-Control": "no-store" };

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const station = parseStationFilter(params.get("station"));
  const before = params.get("before");
  const cursor = before !== null ? positiveId(before) : null;
  if (station === null || (before !== null && cursor === null)) {
    return Response.json({ error: "Invalid history filter." }, { status: 400, headers });
  }
  try {
    const store = historyStore();
    if (!store) return Response.json({ error: "Firebase history is unconfigured." }, { status: 503, headers });
    const now = Date.now();
    const includeLocations = gpsTrackingEnabled();
    const result = params.get("summary") === "1" ? await store.overview(now, includeLocations)
      : await store.history(station, cursor, now, includeLocations);
    return Response.json(result, { headers });
  } catch (error) {
    return Response.json({ error: "History unavailable.", detail: error instanceof Error ? error.message : String(error) }, { status: 503, headers });
  }
}
