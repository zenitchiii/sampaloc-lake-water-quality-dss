import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");
const rail = () => read("../components/landing/LiveRail.tsx");

test("rail fetches the stored reading from the API without caching", () => {
  const source = rail();
  assert.match(source, /fetch\(\s*["']\/api\/firebase\/reading["']/);
  assert.match(source, /cache:\s*["']no-store["']/);
});

test("rail chains a 15 second refresh and clears it on unmount", () => {
  const source = rail();
  assert.match(source, /setTimeout\(\s*refresh\s*,\s*15000\s*\)/);
  assert.match(source, /clearTimeout\(timer\)/);
  assert.match(source, /cancelled/);
});

test("rail falls back to Unavailable for null or missing values", () => {
  const source = rail();
  assert.match(source, /["']Unavailable["']/);
  assert.match(source, /typeof value === ["']number["']/);
  assert.match(source, /status:\s*["']unavailable["']/);
});

test("one client component renders both marquee copies from one fetch", () => {
  const source = rail();
  assert.match(source, /^["']use client["']/m);
  assert.equal((source.match(/fetch\(/g) ?? []).length, 1);
  assert.equal((source.match(/className=["']track["']/g) ?? []).length, 1);
  assert.equal((source.match(/\{tiles\}/g) ?? []).length, 2);
  assert.match(source, /aria-hidden=["']true["']/);
  assert.match(source, /aria-label=["']Latest stored sensor readings["']/);

  const page = read("../app/(landing)/page.tsx");
  assert.match(page, /<LiveRail\s*\/>/);
  assert.doesNotMatch(page, /<FactsStrip/);
});

test("rail shows no verbose status banner and does not claim live data", () => {
  const source = rail();
  for (const text of [
    "Latest stored record",
    "No device record",
    "Unrecognized device record",
    "Firebase unavailable",
  ]) {
    assert.ok(!source.includes(text), `unexpected status text: ${text}`);
  }
  assert.doesNotMatch(source, /latest (live|real-time)/i);
});
