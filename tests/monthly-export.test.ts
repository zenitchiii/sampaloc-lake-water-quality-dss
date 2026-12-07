import assert from "node:assert/strict";
import test from "node:test";
import ExcelJS from "exceljs";
import { buildHistoryWorkbook, parsePeriodMeta } from "../lib/history-export.ts";
import { formatMonthLabel, monthBounds } from "../lib/mock-data.ts";
import type { HistoryEntry } from "../lib/station-history.ts";

test("monthBounds handles standard months, December rollover, leap years, and rejects invalid inputs", () => {
  const dec = monthBounds("2026-12")!;
  assert.equal(dec[0], Date.parse("2026-12-01T00:00:00+08:00"));
  assert.equal(dec[1], Date.parse("2027-01-01T00:00:00+08:00"));
  assert.equal(formatMonthLabel("2026-12"), "December 2026");

  const leapFeb = monthBounds("2028-02")!;
  assert.equal((leapFeb[1] - leapFeb[0]) / 86_400_000, 29);

  assert.equal(monthBounds("2026-00"), null);
  assert.equal(monthBounds("2026-13"), null);
  assert.equal(monthBounds("2026-12-01"), null);
  assert.equal(monthBounds("invalid"), null);
});

test("buildHistoryWorkbook produces a 2-sheet monthly report with Summary and Sensor snapshots", async () => {
  const entries: HistoryEntry[] = [
    {
      id: 2,
      capturedAt: Date.parse("2026-12-02T10:00:00+08:00"),
      gpsObservedAt: null,
      stationId: null,
      coordinates: null,
      gpsStatus: "missing",
      reading: { do: 8.0, temp: 28.0, ph: 8.0, tur: 14, tds: 120 },
    },
    {
      id: 1,
      capturedAt: Date.parse("2026-12-01T09:00:00+08:00"),
      gpsObservedAt: null,
      stationId: null,
      coordinates: null,
      gpsStatus: "missing",
      reading: { do: 6.0, temp: 26.0, ph: 7.4, tur: 10, tds: 110 },
    },
  ];

  const { buffer, filename } = await buildHistoryWorkbook(entries, {
    period: "2026-12",
    station: "all",
    locations: false,
    generatedAt: Date.parse("2026-12-07T19:00:00+08:00"),
  });

  assert.equal(filename, "sampaloc-lake-2026-12.xlsx");
  assert.equal(parsePeriodMeta("2026-12-07").filename, "sampaloc-lake-2026-12-07.xlsx");
  assert.equal(parsePeriodMeta(null).filename, "sampaloc-lake-readings.xlsx");

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(Buffer.from(buffer) as unknown as ArrayBuffer);
  assert.deepEqual(
    wb.worksheets.map((ws) => ws.name),
    ["Summary", "Sensor snapshots"],
  );

  const summary = wb.getWorksheet("Summary")!;
  assert.match(String(summary.getCell("A1").value), /December 2026/);
  // Row 7 is Dissolved oxygen summary (Average = 7.00, Min = 6.00, Max = 8.00)
  assert.equal(summary.getCell("A7").value, "Dissolved oxygen");
  assert.equal(summary.getCell("C7").value, 7);
  assert.equal(summary.getCell("D7").value, 6);
  assert.equal(summary.getCell("E7").value, 8);
  assert.equal(summary.getCell("G7").value, "Normal");

  const raw = wb.getWorksheet("Sensor snapshots")!;
  assert.equal(raw.rowCount, 3); // header + 2 snapshots
});
