import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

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
