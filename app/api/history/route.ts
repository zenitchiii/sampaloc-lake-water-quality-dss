import { configuredFirebase, gpsTrackingEnabled } from "../../../lib/firebase-source.ts";
import { stationStore } from "../../../lib/station-collector.ts";
import { parseStationFilter, positiveId } from "../../../lib/station-history.ts";

export const runtime = "nodejs";
const headers = { "Cache-Control": "no-store" };

function localDevHost(request: Request) {
  const host = request.headers.get("host") ?? "";
  return process.env.NODE_ENV === "development" && /^(?:localhost|127\.0\.0\.1)(?::\d{1,5})?$/i.test(host)
    ? host.toLowerCase() : null;
}

export function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const station = parseStationFilter(params.get("station"));
  const before = params.get("before");
  const cursor = before !== null ? positiveId(before) : null;
  if (station === null || (before !== null && cursor === null)) {
    return Response.json({ error: "Invalid history filter." }, { status: 400, headers });
  }
  try {
    const endpoint = configuredFirebase();
    if (endpoint && process.env.DASHBOARD_DATA_SOURCE !== "demo") {
      const store = stationStore(endpoint);
      const now = Date.now();
      const includeLocations = gpsTrackingEnabled();
      const result = params.get("summary") === "1" ? store.overview(now, includeLocations)
        : { ...store.history(station, cursor, now, includeLocations), canDelete: localDevHost(request) !== null };
      return Response.json(result, { headers });
    }
  } catch {
    return Response.json({ error: "History unavailable." }, { status: 503, headers });
  }
  return Response.json({ error: "Firebase collection is unconfigured." }, { status: 503, headers });
}

export function DELETE(request: Request) {
  const host = localDevHost(request);
  if (!host || request.headers.get("origin") !== `http://${host}`) {
    return Response.json({ error: "Deleting snapshots requires the localhost development dashboard." }, { status: 403, headers });
  }
  const params = new URL(request.url).searchParams;
  const through = params.get("through");
  const single = params.get("id");
  const id = positiveId(through ?? single ?? "");
  if (id === null || (through !== null && single !== null)) {
    return Response.json({ error: "Invalid snapshot ID." }, { status: 400, headers });
  }

  try {
    const endpoint = configuredFirebase();
    if (endpoint && process.env.DASHBOARD_DATA_SOURCE !== "demo") {
      const store = stationStore(endpoint);
      if (through !== null) store.removeReadingsThrough(id);
      else if (!store.removeReading(id)) {
        return Response.json({ error: "Snapshot is no longer available." }, { status: 404, headers });
      }
      return new Response(null, { status: 204, headers });
    }
  } catch {
    return Response.json({ error: "Could not delete snapshot." }, { status: 503, headers });
  }
  return Response.json({ error: "Firebase collection is unconfigured." }, { status: 503, headers });
}
