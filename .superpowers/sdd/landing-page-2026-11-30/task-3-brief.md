# Task 3 brief

Source: docs/superpowers/plans/2026-11-30-landing-page.md

### Task 3: Navigation, hero, and lazy-loaded map

**Files:**
- Create: `components/landing/Nav.tsx`, `Hero.tsx`, `LakeMap.tsx`
- Test: `tests/landing-shell.test.ts`

**Interfaces:**
- Consumes: `nav`, `hero` from Task 1.
- Produces: default exports `Nav`, `Hero`, `LakeMap`. `LakeMap` renders `OpenFreeMap` via `dynamic(() => import("../openfree-map"), { ssr: false, loading: ... })`.

- [ ] **Step 1: Write the failing structural test** at `tests/landing-shell.test.ts`

```ts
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
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --experimental-strip-types --test tests/landing-shell.test.ts`
Expected: FAIL â€” files do not exist.

- [ ] **Step 3: Implement the three components**

- `Nav`: `"use client"`. Sticky pill `<header>` with logo link to `#top`, desktop `<nav aria-label="Sections">` from `nav.links`, black `Open dashboard` `<Link>`; on mobile (`max-width: 860px`) the button and desktop nav are hidden and a hamburger opens a `<aside role="dialog">` with the same links. Close the drawer on link click (delegate via `closest("a[href]")`), Escape, outside backdrop click, and at widths â‰¥861px. Keep focus trap and focus return from the old drawer. Add `aria-expanded` and `aria-controls` on the hamburger.
- `Hero`: eyebrow, `<h1>` built from `hero.before` + `<em>{hero.highlight}</em>` + `hero.after`, lead `hero.subtext`, two CTA links, then `<LakeMap />` in `.landing-map`. Add `id="background"` to the Background section in Task 4, not here.
- `LakeMap`: `dynamic(() => import("../../openfree-map"), { ssr: false, loading: () => <p>Loading mapâ€¦</p> })`, rendered as `<div className="landing-map-card" aria-label="Map of Sampaloc Lake"><Map coordinates={null} label="Sampaloc Lake" initialZoom={14.8} /></div>`. Do not modify `openfree-map.tsx`.

- [ ] **Step 4: Add CSS** for `.landing-map-card` (`border-radius: 24px; 1px solid #ecdfd5; aspect-ratio: 4/3`) and the mobile drawer to `app/landing.css`. Keep the existing `.top`, `.mb`, `.sb`, `.bd` rules; update nav link labels only via data.

- [ ] **Step 5: Run the test to verify it passes**

Run: `node --experimental-strip-types --test tests/landing-shell.test.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add components/landing/Nav.tsx components/landing/Hero.tsx components/landing/LakeMap.tsx tests/landing-shell.test.ts app/landing.css
git commit -m "feat: add landing nav, hero, and lazy map"
```

---

