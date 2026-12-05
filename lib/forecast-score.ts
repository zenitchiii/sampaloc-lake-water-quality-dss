import type { ForecastLogEntry } from "./firebase-history-store.ts";

export type ActualReading = { t: number; do: number };
export type ScoredPair = { day: string; forecast: number; persistence: number; actual: number };
export type Metrics = { n: number; rmse: number | null; mae: number | null; r2: number | null };
export type Score = { model: Metrics; persistence: Metrics; modelWins: number | null };
export type Match = { scored: ScoredPair[]; unscored: string[] };
const MAX_GAP_MS = 10 * 60_000;
const manilaDay = (ms: number) => new Date(ms + 8 * 3600_000).toISOString().slice(0, 10);

/** Changed-only history: actual DO is the last snapshot at or before target, valid only if the next
 *  snapshot is within ten minutes. A wider gap means the reading is unverified, not a real measurement. */
export function matchForecasts(entries: ForecastLogEntry[], readings: ActualReading[]): Match {
  const sorted = [...readings].sort((a, b) => a.t - b.t);
  const scored: ScoredPair[] = [];
  const unscored: string[] = [];
  for (const forecast of entries) {
    let before: ActualReading | null = null;
    let after: ActualReading | null = null;
    for (const reading of sorted) {
      if (reading.t <= forecast.targetTime) before = reading;
      else { after = reading; break; }
    }
    const day = manilaDay(forecast.createdAt);
    if (!before || (before.t < forecast.targetTime && (!after || after.t - before.t > MAX_GAP_MS))) { unscored.push(day); continue; }
    scored.push({ day, forecast: forecast.forecast, persistence: forecast.persistence, actual: before.do });
  }
  return { scored, unscored };
}

export function metrics(actual: number[], predicted: number[]): Metrics {
  const n = actual.length;
  if (n === 0) return { n: 0, rmse: null, mae: null, r2: null };
  let mean = 0;
  for (const value of actual) mean += value;
  mean /= n;
  let ssRes = 0, ssAbs = 0, ssTot = 0;
  for (let i = 0; i < n; i++) {
    const error = predicted[i] - actual[i];
    ssRes += error * error;
    ssAbs += Math.abs(error);
    ssTot += (actual[i] - mean) ** 2;
  }
  return { n, rmse: Math.sqrt(ssRes / n), mae: ssAbs / n, r2: ssTot === 0 ? null : 1 - ssRes / ssTot };
}

export function scoreForecasts(pairs: ScoredPair[]) {
  const score = (rows: ScoredPair[]): Score => {
    const wins = rows.filter(({ forecast, persistence, actual }) =>
      Math.abs(forecast - actual) < Math.abs(persistence - actual)).length;
    return {
      model: metrics(rows.map(({ actual }) => actual), rows.map(({ forecast }) => forecast)),
      persistence: metrics(rows.map(({ actual }) => actual), rows.map(({ persistence }) => persistence)),
      modelWins: rows.length ? wins / rows.length : null,
    };
  };
  const byDay: Record<string, Score> = {};
  for (const day of [...new Set(pairs.map(({ day }) => day))].sort()) {
    byDay[day] = score(pairs.filter((pair) => pair.day === day));
  }
  return { byDay, pooled: score(pairs) };
}
