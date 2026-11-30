import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

test("route group owns / and the old landing component is gone", () => {
  assert.ok(existsSync(new URL("../app/(landing)/page.tsx", import.meta.url)));
  assert.ok(!existsSync(new URL("../components/landing.tsx", import.meta.url)));
});

test("page composes the remaining sections in order", () => {
  const source = readFileSync(new URL("../app/(landing)/page.tsx", import.meta.url), "utf8");
  const ids = ["background", "method", "team", "faqs", "contact"];
  assert.ok(!source.includes('id="limitations"'));
  let cursor = -1;
  for (const id of ids) {
    const at = source.indexOf(`id="${id}"`);
    assert.ok(at > cursor, `section ${id} is missing or out of order`);
    cursor = at;
  }
});

test("anchor scrolling clears the sticky nav", () => {
  const css = readFileSync(new URL("../app/landing.css", import.meta.url), "utf8");
  assert.match(css, /scroll-padding-top/);
});
