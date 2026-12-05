import { historyStore } from "../lib/station-collector.ts";
import { matchForecasts, scoreForecasts, type ActualReading, type Score } from "../lib/forecast-score.ts";

const store = historyStore();
if (!store) throw new Error("Set FIREBASE_DATABASE_URL, HISTORY_FIREBASE_URL and HISTORY_FIREBASE_SECRET.");

const readings: ActualReading[] = [];
for await (const entry of store.readingsForExport("all", false)) {
  if (entry.reading.do !== null) readings.push({ t: entry.capturedAt, do: entry.reading.do });
}
const log = await store.forecastLog();
const { scored, unscored } = matchForecasts(log, readings);
const { byDay, pooled } = scoreForecasts(scored);

const counts = new Map<string, { scored: number; unscored: number }>();
const bucket = (day: string) => {
  let value = counts.get(day);
  if (!value) { value = { scored: 0, unscored: 0 }; counts.set(day, value); }
  return value;
};
for (const pair of scored) bucket(pair.day).scored++;
for (const day of unscored) bucket(day).unscored++;

const number = (value: number | null) => value === null ? "n/a" : value.toFixed(3);
const percent = (value: number | null) => value === null ? "n/a" : `${(value * 100).toFixed(0)}%`;
const line = (label: string, count: { scored: number; unscored: number }, score: Score) =>
  `${label.padEnd(12)} ${String(count.scored).padStart(6)} ${String(count.unscored).padStart(8)}   ` +
  `${number(score.model.rmse).padStart(7)} ${number(score.model.mae).padStart(7)} ${number(score.model.r2).padStart(7)}   ` +
  `${number(score.persistence.rmse).padStart(7)} ${number(score.persistence.mae).padStart(7)} ${number(score.persistence.r2).padStart(7)}   ` +
  `${percent(score.modelWins).padStart(10)}`;

console.log(`Forecasts logged: ${log.length} · scored: ${scored.length} · unscored (data gap): ${unscored.length}`);
console.log("Day          scored unscored   Model RMSE    MAE     R2   Persistence RMSE    MAE     R2  Model wins");
for (const day of [...counts.keys()].sort()) {
  console.log(line(day, counts.get(day)!, byDay[day] ?? scoreForecasts([]).pooled));
}
console.log(line("POOLED", { scored: scored.length, unscored: unscored.length }, pooled));
