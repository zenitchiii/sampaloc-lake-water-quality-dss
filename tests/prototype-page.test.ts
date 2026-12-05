import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { PROTOTYPE_CAMERA_PRESETS, PROTOTYPE_PARTS, getPrototypePart } from "../lib/prototype-spec.ts";

test("prototype spec defines all 11 hardware subsystems and valid camera presets", () => {
  assert.equal(PROTOTYPE_PARTS.length, 11);
  assert.equal(PROTOTYPE_CAMERA_PRESETS.length, 4);
  const ids = new Set(PROTOTYPE_PARTS.map((p) => p.id));
  assert.equal(ids.size, PROTOTYPE_PARTS.length);
  for (const part of PROTOTYPE_PARTS) {
    assert.equal(getPrototypePart(part.id).id, part.id);
    assert.equal(part.cameraPosition.length, 3);
    assert.equal(part.cameraTarget.length, 3);
    assert.ok(part.details.length >= 2);
  }
});

test("prototype route exists and viewer is dynamically imported with SSR disabled", () => {
  const route = readFileSync(new URL("../app/dashboard/prototype/page.tsx", import.meta.url), "utf8");
  const section = readFileSync(new URL("../components/prototype-section.tsx", import.meta.url), "utf8");
  const dashboard = readFileSync(new URL("../components/dashboard.tsx", import.meta.url), "utf8");

  assert.match(route, /PrototypeView/);
  assert.match(section, /dynamic\(\(\) => import\("\.\/prototype-viewer"\),[\s\S]*ssr:\s*false/);
  assert.match(dashboard, /page:\s*"prototype"/);
});
