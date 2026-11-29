import ExcelJS from "exceljs";
import { configuredFirebase, gpsTrackingEnabled } from "../../../../lib/firebase-source.ts";
import { stationStore } from "../../../../lib/station-collector.ts";
import { CAPTURE_UNITS, parseStationFilter, stationLabel } from "../../../../lib/station-history.ts";

export const runtime = "nodejs";
const noStore = { "Cache-Control": "no-store" };
const excelType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const phtOffset = 8 * 60 * 60 * 1000;

function addSheet(workbook: ExcelJS.Workbook, index: number, locations: boolean) {
  const sheet = workbook.addWorksheet(index === 1 ? "Sensor snapshots" : `Sensor snapshots ${index}`, {
    views: [{ state: "frozen", ySplit: 1 }],
  });
  sheet.columns = [
    { header: "Captured (PHT)", width: 25, style: { numFmt: "dd mmm yyyy h:mm:ss AM/PM" } },
    { header: `Dissolved oxygen (${CAPTURE_UNITS.do.trim()})`, width: 25 },
    { header: `Temperature (${CAPTURE_UNITS.temp.trim()})`, width: 20 },
    { header: "pH", width: 12 },
    { header: `Turbidity (${CAPTURE_UNITS.tur.trim()})`, width: 20 },
    { header: `TDS probe EC (${CAPTURE_UNITS.tds.trim()})`, width: 22 },
  ];
  if (locations) {
    const columns = [
      { header: "Station", width: 16 },
      { header: "Latitude", width: 15 },
      { header: "Longitude", width: 15 },
    ];
    columns.forEach((column, i) => {
      const target = sheet.getColumn(7 + i);
      target.header = column.header;
      target.width = column.width;
    });
  }
  const header = sheet.getRow(1);
  header.height = 23;
  header.font = { bold: true, color: { argb: "FFFFFFFF" } };
  header.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF243746" } };
  header.alignment = { vertical: "middle" };
  return sheet;
}

export async function GET(request: Request) {
  const station = parseStationFilter(new URL(request.url).searchParams.get("station"));
  if (station === null) {
    return Response.json({ error: "Invalid history filter." }, { status: 400, headers: noStore });
  }
  try {
    const endpoint = configuredFirebase();
    if (!endpoint || process.env.DASHBOARD_DATA_SOURCE === "demo") {
      return Response.json({ error: "Sensor history is unavailable." }, { status: 503, headers: noStore });
    }
    const locations = gpsTrackingEnabled();
    const workbook = new ExcelJS.Workbook();
    let sheetNumber = 1;
    let sheet = addSheet(workbook, sheetNumber, locations);
    for (const entry of stationStore(endpoint).readingsForExport(station, locations)) {
      if (sheet.rowCount === 1_048_576) sheet = addSheet(workbook, ++sheetNumber, locations);
      const reading = entry.reading;
      // Excel has no timezone on date cells, so encode the Philippine wall time.
      sheet.addRow([
        new Date(entry.capturedAt + phtOffset),
        reading.do, reading.temp, reading.ph, reading.tur, reading.tds,
        ...(locations ? [stationLabel(entry.stationId), entry.coordinates?.latitude, entry.coordinates?.longitude] : []),
      ]);
    }
    for (const page of workbook.worksheets) {
      page.autoFilter = { from: { row: 1, column: 1 }, to: { row: page.rowCount, column: page.columnCount } };
    }
    return new Response(new Uint8Array(await workbook.xlsx.writeBuffer()), {
      headers: {
        ...noStore,
        "Content-Type": excelType,
        "Content-Disposition": 'attachment; filename="sampaloc-lake-readings.xlsx"',
      },
    });
  } catch {
    return Response.json({ error: "Could not prepare the Excel workbook." }, { status: 503, headers: noStore });
  }
}
