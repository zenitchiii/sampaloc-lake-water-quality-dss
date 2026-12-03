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

test("mobile header includes a dashboard link", () => {
  const source = read("../components/landing/Nav.tsx");
  assert.match(source, /className="btn mdb" href=\{nav\.dashboardHref\}/);
  const css = read("../app/landing.css");
  assert.match(css, /\.landing-page \.mdb\{display:inline-flex/);
});

test("mobile menu toggles the root class that reveals the drawer and backdrop", () => {
  const source = read("../components/landing/Nav.tsx");
  assert.match(source, /querySelector(?:<[^>]+>)?\(\s*["']\.landing-page["']\s*\)/);
  assert.match(source, /classList\.add\(\s*["']menu-open["']\s*\)/);
  assert.match(source, /classList\.remove\(\s*["']menu-open["']\s*\)/);
  const css = read("../app/landing.css");
  assert.match(css, /\.landing-page\.menu-open \.sb/);
  assert.match(css, /\.landing-page\.menu-open \.bd/);
});

test("map wrapper exposes an accessible name without duplicating the inner region", () => {
  const source = read("../components/landing/LakeMap.tsx");
  assert.match(source, /aria-label=["']Map of Sampaloc Lake["']/);
  assert.doesNotMatch(source, /role=["']region["']/);
});
