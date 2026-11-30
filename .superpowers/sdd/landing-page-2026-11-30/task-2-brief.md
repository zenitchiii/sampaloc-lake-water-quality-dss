# Task 2 brief

Source: docs/superpowers/plans/2026-11-30-landing-page.md

### Task 2: Presentational section components

**Files:**
- Create: `components/landing/CardGrid.tsx`, `FactsStrip.tsx`, `PhotoBanner.tsx`, `ParametersTable.tsx`, `Team.tsx`, `Faq.tsx`, `Contact.tsx`
- Test: `tests/landing-sections.test.ts`

**Interfaces:**
- Consumes: all constants from Task 1.
- Produces: default-exported React components `CardGrid({ items, numbered? })`, `FactsStrip`, `PhotoBanner`, `ParametersTable`, `Team`, `Faq`, `Contact`. `CardGrid` accepts `items: { title: string; text: string }[]` and optional `numbered?: boolean`.

- [ ] **Step 1: Write the failing structural test** at `tests/landing-sections.test.ts`

```ts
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
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --experimental-strip-types --test tests/landing-sections.test.ts`
Expected: FAIL â€” components and CSS rule do not exist yet.

- [ ] **Step 3: Implement the components**

- `CardGrid`: renders `items` as `<div className="card rv">` with optional `<span className="num">{index + 1}</span>`, `<h3>{title}</h3>`, `<p>{text}</p>`. No client JS.
- `FactsStrip`: four `<div className="tile">` from `facts`, with `title` and `text`.
- `PhotoBanner`: `<figure className="lake-photo rv">` with `next/image` at `width={4416} height={1472}` using `photo.src`/`photo.alt`, overlay `<strong>{photo.title}</strong>`, and `<figcaption>` with the three `photo.credit` entries joined by ` Â· `, the first two as links using `photo.photoHref`/`photo.licenseHref`.
- `ParametersTable`: `<table>` with headers `Parameter | Unit | Sensor | Guideline` and exactly these rows â€” `Dissolved oxygen | mg/L | Probe | 5.0â€“9.0`; `Temperature | Â°C | Probe | 25â€“32`; `pH | â€” | Probe | 6.5â€“8.5`; `Turbidity | NTU | Sensor | 1â€“50`; `TDS | ÂµS/cm | Sensor | 50â€“800`. Wrap the table in `<div className="parameters-scroll">`. Render `limitations[2]` below as the note that ranges do not rate the whole lake.
- `Team`: `<ul>` of four `<li>` with `next/image` `width={44} height={44}` (CSS makes them circles) and `alt={name}`, then `<p>{team.credit}</p>`.
- `Faq`: map `faqs` to native `<details className="q rv"><summary>{question}</summary><p>{answer}</p></details>`. The `+`/`â€“` toggle is CSS-only via `details[open] summary::after`.
- `Contact`: card with `campus`, `course`, a `<dl>` for representative/email (mailto link)/facebook, then a `.band` CTA with `hero`-style orange button linking to `nav.dashboardHref`.

- [ ] **Step 4: Add the CSS** to `app/landing.css`

Append light-only rules for `.tile`, `.card`, `.num`, `.parameters-scroll`, `.parameters-scroll table`, `.researchers li img` (44px circle), `.q summary` (keyboard focus ring, `+`/`â€“` marker), `.band .btn` (orange background). Use the tokens from Global Constraints. Do not add `prefers-color-scheme` rules and do not edit `globals.css`.

- [ ] **Step 5: Run the test to verify it passes**

Run: `node --experimental-strip-types --test tests/landing-sections.test.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add components/landing tests/landing-sections.test.ts app/landing.css
git commit -m "feat: add landing page section components"
```

---

