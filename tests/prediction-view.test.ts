import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");
const hook = () => read("../components/use-forecast.ts");
const dashboard = () => read("../components/dashboard.tsx");

test("forecast hook polls the prediction API every 60 seconds and cleans up", () => {
  const source = hook();
  assert.match(source, /^["']use client["']/m);
  assert.match(source, /fetch\(\s*["']\/api\/prediction["']/);
  assert.match(source, /cache:\s*["']no-store["']/);
  assert.match(source, /60_000/);
  assert.match(source, /clearTimeout\(timer\)/);
  assert.match(source, /AbortController/);
});

test("prediction page replaces the placeholder and names the experimental forecast details", () => {
  const source = dashboard();
  const view = source.match(/export function PredictionView\(\) \{[\s\S]*?\n\}/)?.[0] ?? "";
  assert.match(source, /import\s*\{[^}]*useForecast[^}]*\}/s);
  assert.match(view, /<ForecastBox \/>/);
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
  assert.match(source, /useForecast\(source\.kind === ["']firebase["']\)/);
  assert.match(read("../app/dashboard.css"), /\.dashboard-page \.forecast-box/);
});
