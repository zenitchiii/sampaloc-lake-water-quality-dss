import ExcelJS from "exceljs";
import { summarizeEntries, type PeriodSummary } from "./history-store.ts";
import { PARAMETERS, PARAMETER_KEYS, formatMonthLabel, parameterLabel, rangeStatus } from "./mock-data.ts";
import { PHT_OFFSET_MS, formatCaptureTime } from "./pht-time.ts";
import { CAPTURE_UNITS, stationLabel, type HistoryEntry, type StationFilter } from "./station-history.ts";

export function parsePeriodMeta(period: string | null): { filename: string; label: string } {
  if (period && /^\d{4}-\d{2}$/.test(period)) {
    return { filename: `sampaloc-lake-${period}.xlsx`, label: formatMonthLabel(period) };
  }
  if (period && /^\d{4}-\d{2}-\d{2}$/.test(period)) {
    const ms = Date.parse(`${period}T00:00:00+08:00`);
    const label = Number.isFinite(ms)
      ? new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Manila", day: "2-digit", month: "short", year: "numeric" }).format(new Date(ms))
      : period;
    return { filename: `sampaloc-lake-${period}.xlsx`, label };
  }
  return { filename: "sampaloc-lake-readings.xlsx", label: "All Recorded Dates" };
}

function addSummarySheet(
  workbook: ExcelJS.Workbook,
  summary: PeriodSummary,
  periodLabel: string,
  station: StationFilter,
  locations: boolean,
  generatedAt: number,
) {
  const sheet = workbook.addWorksheet("Summary", {
    views: [{ state: "frozen", ySplit: 6 }],
  });
  sheet.columns = [
    { width: 24 },
    { width: 12 },
    { width: 14 },
    { width: 14 },
    { width: 14 },
    { width: 16 },
    { width: 16 },
    { width: 14 },
  ];

  sheet.mergeCells("A1:H1");
  const title = sheet.getCell("A1");
  title.value = `Sampaloc Lake Water Quality Report — ${periodLabel}`;
  title.font = { bold: true, size: 14, color: { argb: "FFFFFFFF" } };
  title.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF243746" } };
  title.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  sheet.getRow(1).height = 28;

  sheet.getRow(2).values = ["Period:", periodLabel, "", "Generated (PHT):", formatCaptureTime(generatedAt)];
  sheet.getRow(3).values = [
    "Scope:",
    locations ? (station === "all" ? "All stations" : station === "unassigned" ? "Unassigned" : stationLabel(station)) : "All readings",
    "",
    "Total snapshots:",
    summary.totalSnapshots,
    "Days recorded:",
    summary.daysRecorded,
  ];
  sheet.getRow(4).values = [
    "Sampling depth:",
    "Surface / Epilimnion (~0.2–0.3 m)",
    "",
    "Core parameters:",
    "DO, Temperature, pH",
  ];
  for (const r of [2, 3, 4]) {
    sheet.getRow(r).font = { size: 10, color: { argb: "FF334155" } };
    sheet.getCell(`A${r}`).font = { bold: true, size: 10 };
    sheet.getCell(`D${r}`).font = { bold: true, size: 10 };
    if (r === 3) sheet.getCell("F3").font = { bold: true, size: 10 };
  }

  const headerRow = sheet.getRow(6);
  headerRow.values = ["Parameter", "Unit", "Average", "Minimum", "Maximum", "Normal Range", "Status", "Samples"];
  headerRow.height = 22;
  headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
  headerRow.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF243746" } };
  headerRow.alignment = { vertical: "middle" };

  for (const key of PARAMETER_KEYS) {
    const meta = PARAMETERS[key];
    const stat = summary.parameters[key];
    const round = (v: number | null) => (v === null ? null : Number(v.toFixed(2)));
    const row = sheet.addRow([
      parameterLabel(key),
      meta.u || "—",
      round(stat.avg),
      round(stat.min),
      round(stat.max),
      `${meta.lo}–${meta.hi}`,
      rangeStatus(key, stat.avg),
      stat.count,
    ]);
    row.getCell(3).numFmt = "0.00";
    row.getCell(4).numFmt = "0.00";
    row.getCell(5).numFmt = "0.00";
  }

  const dailyTitleRowIdx = sheet.rowCount + 2;
  sheet.mergeCells(`A${dailyTitleRowIdx}:G${dailyTitleRowIdx}`);
  const dailyTitle = sheet.getCell(`A${dailyTitleRowIdx}`);
  dailyTitle.value = "Daily Averages (PHT)";
  dailyTitle.font = { bold: true, size: 11, color: { argb: "FF1E293B" } };

  const dailyHeader = sheet.addRow([
    "Date (PHT)",
    "Readings",
    `Avg DO (${CAPTURE_UNITS.do.trim()})`,
    `Avg Temp (${CAPTURE_UNITS.temp.trim()})`,
    "Avg pH",
    `Avg Turbidity (${CAPTURE_UNITS.tur.trim()})`,
    `Avg TDS/EC (${CAPTURE_UNITS.tds.trim()})`,
  ]);
  dailyHeader.height = 22;
  dailyHeader.font = { bold: true, color: { argb: "FFFFFFFF" } };
  dailyHeader.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF243746" } };
  dailyHeader.alignment = { vertical: "middle" };

  for (const day of summary.daily) {
    const round = (v: number | null) => (v === null ? null : Number(v.toFixed(2)));
    const row = sheet.addRow([
      day.day,
      day.snapshots,
      round(day.avg.do),
      round(day.avg.temp),
      round(day.avg.ph),
      round(day.avg.tur),
      round(day.avg.tds),
    ]);
    for (const col of [3, 4, 5, 6, 7]) row.getCell(col).numFmt = "0.00";
  }
}

function addSnapshotSheet(workbook: ExcelJS.Workbook, index: number, locations: boolean) {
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

export async function buildHistoryWorkbook(
  entries: AsyncIterable<HistoryEntry> | Iterable<HistoryEntry>,
  opts: { period: string | null; station: StationFilter; locations: boolean; generatedAt?: number },
): Promise<{ buffer: Uint8Array; filename: string }> {
  const { filename, label } = parsePeriodMeta(opts.period);
  const collected: HistoryEntry[] = [];
  for await (const entry of entries) {
    collected.push(entry);
  }
  const summary = summarizeEntries(collected);
  const workbook = new ExcelJS.Workbook();
  addSummarySheet(workbook, summary, label, opts.station, opts.locations, opts.generatedAt ?? Date.now());

  let sheetNumber = 1;
  let sheet = addSnapshotSheet(workbook, sheetNumber, opts.locations);
  for (const entry of collected) {
    if (sheet.rowCount === 1_048_576) sheet = addSnapshotSheet(workbook, ++sheetNumber, opts.locations);
    const reading = entry.reading;
    sheet.addRow([
      new Date(entry.capturedAt + PHT_OFFSET_MS),
      reading.do, reading.temp, reading.ph, reading.tur, reading.tds,
      ...(opts.locations ? [stationLabel(entry.stationId), entry.coordinates?.latitude, entry.coordinates?.longitude] : []),
    ]);
  }
  for (const page of workbook.worksheets) {
    if (page.name.startsWith("Sensor snapshots")) {
      page.autoFilter = { from: { row: 1, column: 1 }, to: { row: page.rowCount, column: page.columnCount } };
    }
  }
  return { buffer: new Uint8Array(await workbook.xlsx.writeBuffer()), filename };
}
