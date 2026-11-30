import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parameters } from "../lib/landing-content.ts";

const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");

test("FAQs use native details/summary so keyboard toggling works", () => {
  const source = read("../components/landing/Faq.tsx");
  assert.match(source, /<details/);
  assert.match(source, /<summary/);
  assert.ok(!source.includes("useState"), "FAQ must not require JS state");
});

test("parameters table scrolls horizontally inside its card", () => {
  const css = read("../app/landing.css");
  assert.match(css, /\.parameters-scroll\{[^}]*overflow-x:\s*auto/);
});

test("open FAQ answers are indented like their summaries", () => {
  const css = read("../app/landing.css");
  assert.match(css, /\.landing-page \.q p\{padding:0 16px 16px/);
});

test("parameter rows live in the shared copy file", () => {
  assert.deepEqual(parameters, [
    { parameter: "Dissolved oxygen", unit: "mg/L", sensor: "Probe", guideline: "5.0–9.0" },
    { parameter: "Temperature", unit: "°C", sensor: "Probe", guideline: "25–32" },
    { parameter: "pH", unit: "—", sensor: "Probe", guideline: "6.5–8.5" },
    { parameter: "Turbidity", unit: "NTU", sensor: "Sensor", guideline: "1–50" },
    { parameter: "TDS", unit: "µS/cm", sensor: "Sensor", guideline: "50–800" },
  ]);
  assert.ok(!read("../components/landing/ParametersTable.tsx").includes("Dissolved oxygen"), "table rows must come from landing-content");
});
