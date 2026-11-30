# Task 4 brief

Source: docs/superpowers/plans/2026-11-30-landing-page.md

### Task 4: Compose the page and remove the old landing

**Files:**
- Create: `app/(landing)/page.tsx`
- Delete: `app/page.tsx`, `components/landing.tsx`
- Modify: `app/landing.css` (anchor offsets and remaining layout)

**Interfaces:**
- Consumes: every component from Tasks 2â€“3 and the constants from Task 1.

- [ ] **Step 1: Write the failing structural test** at `tests/landing-page.test.ts`

```ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

test("route group owns / and the old landing component is gone", () => {
  assert.ok(existsSync(new URL("../app/(landing)/page.tsx", import.meta.url)));
  assert.ok(!existsSync(new URL("../components/landing.tsx", import.meta.url)));
});

test("page composes all fourteen sections in order", () => {
  const source = readFileSync(new URL("../app/(landing)/page.tsx", import.meta.url), "utf8");
  const ids = ["background", "method", "limitations", "team", "faqs", "contact"];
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
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --experimental-strip-types --test tests/landing-page.test.ts`
Expected: FAIL â€” route group file does not exist.

- [ ] **Step 3: Implement `app/(landing)/page.tsx`**

Import `../../app/landing.css`. Render `<div className="landing-page" id="top">` containing `<Nav />` and `<main>` with, in order:
1. `<Hero />`
2. `<FactsStrip />` inside a `.rail`
3. `<PhotoBanner />`
4. `<section id="background">` â€” `headings.background` + `<CardGrid items={background} />`
5. `<section>` â€” `headings.objectives` + `<CardGrid items={objectives} numbered />`
6. `<section id="method">` â€” `headings.method` + `<CardGrid items={method.flow} numbered />`, then two plain cards with headings `Regression` and `Validation` whose text is `method.regression` and `method.validation`
7. `<section id="limitations">` â€” `headings.limitations` + one card with five `<li>` from `limitations`
8. `<section id="team">` â€” `headings.team` + `<Team />`
9. `<section id="faqs">` â€” `headings.faqs` + `<Faq />`
10. `<section>` â€” `headings.references` + a `<ul>` of the five `references` (label plus optional note)
11. `<section id="contact">` â€” `<Contact />`
12. `<footer>{footer}</footer>`

Use the copy constants for every string. `Contact` renders `headings.cta` on the final band.

- [ ] **Step 4: Update CSS** for anchor offsets (`scroll-behavior: smooth` on `html`, `scroll-padding-top` on `.landing-page`), the main white panel (28px radius, soft shadow), and the section layouts at 360px/768px/1280px. Keep light-only. Do not touch `globals.css`.

- [ ] **Step 5: Delete** `app/page.tsx` and `components/landing.tsx`.

- [ ] **Step 6: Verify**

Run: `npm test && npm run typecheck && npm run build`
Expected: all tests pass, typecheck clean, build succeeds with `/` still listed as a route.

- [ ] **Step 7: Manual viewport check** at 360px, 768px, and 1280px: no horizontal scroll, hamburger menu opens/closes, FAQ details toggle with keyboard, map card shows controls and attribution, photo credit visible.

- [ ] **Step 8: Commit**

```bash
git add -A
git commit -m "feat: rebuild landing page with thesis sections"
```
