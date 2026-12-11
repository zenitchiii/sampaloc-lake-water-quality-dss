import ExcelJS from "exceljs";
import { HORIZON_LABELS, type ForecastHorizon } from "./do-forecast.ts";
import { scoreForecasts, type Score } from "./forecast-score.ts";
import type { HistoryStore } from "./history-store.ts";
import { PHT_OFFSET_MS, formatCaptureTime, phtDayString } from "./pht-time.ts";

const MAX_GAP_MS = 10 * 60_000;

export type VerifiedForecastPoint = {
  createdAt: number;
  targetTime: number;
  day: string;
  forecast: number;
  persistence: number;
  actual: number;
  error: number;
};

export type VerificationData = {
  horizonMinutes: ForecastHorizon;
  pendingCount: number;
  unscoredCount: number;
  matched: VerifiedForecastPoint[];
  score: Score;
};

export async function computeVerification(
  store: HistoryStore,
  horizon: ForecastHorizon,
  now = Date.now(),
): Promise<VerificationData> {
  const allLogged = await store.forecastLog();
  const logged = allLogged.filter((entry) => (entry.horizonMinutes ?? 120) === horizon);
  const due = logged.filter((entry) => entry.targetTime <= now);
  const pendingCount = logged.length - due.length;

  if (due.length === 0) {
    return {
      horizonMinutes: horizon,
      pendingCount,
      unscoredCount: 0,
      matched: [],
      score: scoreForecasts([]).pooled,
    };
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
  return { horizonMinutes: horizon, pendingCount, unscoredCount, matched, score: pooled };
}

export async function buildVerificationWorkbook(
  data: VerificationData,
  generatedAt = Date.now(),
): Promise<{ buffer: Uint8Array; filename: string }> {
  const label = HORIZON_LABELS[data.horizonMinutes];
  const wb = new ExcelJS.Workbook();

  const summary = wb.addWorksheet("Summary", { views: [{ state: "frozen", ySplit: 5 }] });
  summary.columns = [{ width: 26 }, { width: 18 }, { width: 18 }, { width: 18 }];
  summary.mergeCells("A1:D1");
  const title = summary.getCell("A1");
  title.value = `Sampaloc Lake DO Prediction Verification (${label})`;
  title.font = { bold: true, size: 13, color: { argb: "FFFFFFFF" } };
  title.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF243746" } };
  title.alignment = { vertical: "middle", indent: 1 };
  summary.getRow(1).height = 28;

  summary.addRow(["Generated (PHT):", formatCaptureTime(generatedAt), "Horizon:", label]);
  summary.addRow(["Matched pairs:", data.matched.length, "Pending / Unscored:", `${data.pendingCount} / ${data.unscoredCount}`]);
  summary.addRow([]);

  const hdr = summary.addRow(["Metric", "Ridge Model", "Persistence Baseline", "Notes"]);
  hdr.height = 22;
  hdr.font = { bold: true, color: { argb: "FFFFFFFF" } };
  hdr.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF243746" } };

  const fmt = (v: number | null) => (v === null ? null : Number(v.toFixed(4)));
  summary.addRow(["RMSE (mg/L)", fmt(data.score.model.rmse), fmt(data.score.persistence.rmse), "Lower is better"]);
  summary.addRow(["MAE (mg/L)", fmt(data.score.model.mae), fmt(data.score.persistence.mae), "Mean absolute error"]);
  summary.addRow(["R²", fmt(data.score.model.r2), fmt(data.score.persistence.r2), "1.0 is ideal"]);
  summary.addRow([
    "Beat Persistence (%)",
    data.score.modelWins === null ? null : `${(data.score.modelWins * 100).toFixed(1)}%`,
    "—",
    "Share of pairs where model beat persistence",
  ]);

  const rows = wb.addWorksheet("Matched Predictions", { views: [{ state: "frozen", ySplit: 1 }] });
  rows.columns = [
    { header: "Created (PHT)", width: 24, style: { numFmt: "dd mmm yyyy h:mm:ss AM/PM" } },
    { header: "Target Time (PHT)", width: 24, style: { numFmt: "dd mmm yyyy h:mm:ss AM/PM" } },
    { header: "Predicted DO (mg/L)", width: 20 },
    { header: "Actual DO (mg/L)", width: 18 },
    { header: "Persistence DO (mg/L)", width: 22 },
    { header: "Error (Pred - Actual)", width: 22 },
    { header: "Abs Error (mg/L)", width: 18 },
  ];
  const rh = rows.getRow(1);
  rh.height = 23;
  rh.font = { bold: true, color: { argb: "FFFFFFFF" } };
  rh.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF243746" } };

  for (const pt of data.matched) {
    rows.addRow([
      new Date(pt.createdAt + PHT_OFFSET_MS),
      new Date(pt.targetTime + PHT_OFFSET_MS),
      Number(pt.forecast.toFixed(4)),
      Number(pt.actual.toFixed(4)),
      Number(pt.persistence.toFixed(4)),
      Number(pt.error.toFixed(4)),
      Number(Math.abs(pt.error).toFixed(4)),
    ]);
  }
  rows.autoFilter = { from: { row: 1, column: 1 }, to: { row: Math.max(1, rows.rowCount), column: 7 } };

  const buffer = new Uint8Array(await wb.xlsx.writeBuffer());
  const day = phtDayString(generatedAt);
  return { buffer, filename: `sampaloc-lake-do-verification-${data.horizonMinutes}m-${day}.xlsx` };
}
