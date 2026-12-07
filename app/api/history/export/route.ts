import { gpsTrackingEnabled } from "../../../../lib/firebase-source.ts";
import { buildHistoryWorkbook } from "../../../../lib/history-export.ts";
import { historyStore } from "../../../../lib/station-collector.ts";
import { parseHistoryRange, parseStationFilter } from "../../../../lib/station-history.ts";

export const runtime = "nodejs";
const noStore = { "Cache-Control": "no-store" };
const excelType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const station = parseStationFilter(params.get("station"));
  const { range, invalid } = parseHistoryRange(params);
  if (station === null || invalid) {
    return Response.json({ error: "Invalid history filter." }, { status: 400, headers: noStore });
  }
  try {
    const store = historyStore();
    if (!store) {
      return Response.json({ error: "Sensor history is unavailable." }, { status: 503, headers: noStore });
    }
    const locations = gpsTrackingEnabled();
    const { buffer, filename } = await buildHistoryWorkbook(
      store.readingsForExport(station, locations, range),
      { period: params.get("period"), station, locations },
    );
    return new Response(new Uint8Array(buffer), {
      headers: {
        ...noStore,
        "Content-Type": excelType,
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch {
    return Response.json({ error: "Could not prepare the Excel workbook." }, { status: 503, headers: noStore });
  }
}
