import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");

test("map is dynamically imported with SSR disabled", () => {
  const source = read("../components/landing/LakeMap.tsx");
  assert.match(source, /next\/dynamic/);
  assert.match(source, /ssr:\s*false/);
});

test("mobile menu closes on link click and Escape", () => {
  const source = read("../components/landing/Nav.tsx");
  assert.match(source, /closest\(["']a\[href\]["']\)/);
  assert.match(source, /Escape/);
});

test("nav hides the desktop dashboard button on mobile", () => {
  const css = read("../app/landing.css");
  assert.match(css, /@media\s*\(max-width:\s*860px\)/);
});
