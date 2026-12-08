import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");
const hook = () => read("../components/use-forecast.ts");
const dashboard = () => read("../components/dashboard.tsx");

test("forecast hook polls the prediction API every 60 seconds and cleans up", () => {
  const source = hook();
  assert.match(source, /^["']use client["']/m);
  assert.match(source, /\/api\/prediction/);
  assert.match(source, /fetch\(\s*endpoint/);
  assert.match(source, /cache:\s*["']no-store["']/);
  assert.match(source, /60_000/);
  assert.match(source, /clearTimeout\(timer\)/);
  assert.match(source, /AbortController/);
});

test("prediction page replaces the placeholder and names the experimental forecast details", () => {
  const source = dashboard();
  const view = source.match(/export function PredictionView\(\) \{[\s\S]*?\n\}/)?.[0] ?? "";
  assert.match(source, /import\s*\{[^}]*useForecast[^}]*\}/s);
  assert.match(view, /<ForecastBox\b/);
  assert.match(view, /<PredictionVerification\b/);
  assert.doesNotMatch(view, /UnavailableView/);
  assert.match(source, /Experimental/);
  assert.match(source, /Persistence/);
  assert.match(source, /Target/);
  assert.match(source, /result\.version/);
  assert.match(source, /result\??\.reason/);
});

test("dashboard Home shows the same forecast box", () => {
  const source = dashboard();
  assert.match(source, /export function HomeView\([\s\S]*?<ForecastBox \/>/);
  assert.match(source, /useForecast\(source\.kind === ["']firebase["'],\s*horizon\)/);
  assert.match(read("../app/dashboard.css"), /\.dashboard-page \.forecast-box/);
});

test("regression page shows the fitted artifact and the LODO comparison", () => {
  const source = dashboard();
  assert.match(source, /getForecastModel\(horizon\)/);
  const view = source.match(/export function RegressionView\(\) \{[\s\S]*?\n\}/)?.[0] ?? "";
  assert.doesNotMatch(view, /UnavailableView/);
  assert.match(view, /model\.version/);
  assert.match(view, /model\.features\.map/);
  assert.match(view, /model\.coef/);
  assert.match(view, /lodoRMSE/);
  assert.match(view, /persistenceRMSE/);
  assert.match(view, /unvalidated/i);
  assert.match(view, /coef-chart/);
  assert.match(source, /Dissolved oxygen \(5-min avg\)/);
  assert.match(source, /Temperature \(°C\)/);
});

test("forecast box badges the predicted DO and shows its delta against persistence", () => {
  const view = dashboard().match(/function ForecastBox\([\s\S]*?(?=\nexport function HomeView)/)?.[0] ?? "";
  assert.match(view, /<ReadingStatus parameter=["']do["'] value=\{result\.forecast\}/);
  assert.match(view, /result\.forecast - result\.persistence/);
  assert.match(view, /forecast-delta/);
});

test("off-hours forecast gives a resume time instead of an error", () => {
  const view = dashboard().match(/function ForecastBox\([\s\S]*?(?=\nexport function HomeView)/)?.[0] ?? "";
  assert.match(view, /Forecasts resume at 9:00 AM PHT/);
  assert.match(view, /validated only/);
});

test("overview shows collector freshness beside the live clock", () => {
  const view = dashboard().match(/export function HomeView\([\s\S]*?\n\}/)?.[0] ?? "";
  assert.match(view, /Collector active/);
  assert.match(view, /Collector (stale|waiting|idle)/);
  assert.match(view, /last checked/);
});
