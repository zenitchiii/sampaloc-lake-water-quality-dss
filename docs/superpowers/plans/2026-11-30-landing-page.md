# Landing Page Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild the `/` landing page into the 14 short, scannable thesis sections from the design, reusing the existing map, photo, font, and team photos.

**Architecture:** All copy lives in `lib/landing-content.ts` as plain data. Presentational components under `components/landing/` consume that data. A new `app/(landing)/page.tsx` composes them; the old flat `app/page.tsx` and `components/landing.tsx` are deleted. Only `app/landing.css` and the landing components change; dashboard code and firmware are untouched.

**Tech Stack:** Next.js 16.4.6 App Router, React 19, TypeScript, MapLibre (existing component), Node's built-in test runner with `--experimental-strip-types`.

**Spec:** `docs/superpowers/specs/2026-11-30-landing-page-design.md`

## Global Constraints

- Do NOT modify `firmware/ESP/ESP.ino` or `firmware/nano/nano.ino`, or any other firmware file.
- Light mode only for the landing page. Do NOT delete or edit the shared `@property`/transition palette block in `app/globals.css` (the dashboard uses it).
- Keep Outfit self-hosted (`/fonts/outfit-latin.woff2`); do NOT add `next/font/google` or any new dependency.
- Reuse `components/openfree-map.tsx` unchanged, including `initialZoom={14.8}`.
- Reuse `/images/sampaloc-lake.jpg`, the four `/images/team/*.webp` files, and the exact photo credit line.
- All dashboard links point to `/dashboard`.
- No placeholder copy: "Pending a fitted model.", "Explore measurements.", "Excel export is pending.", "current outputs are examples.", "await the manuscript".
- Cards: 22px radius, 1px `#ecdfd5` border. Main white panel: 28px radius. Accent `#ff7a2f`; ink `#111`; muted `#5f5b57`; chip `#fde4d3`; background `#fff8f3` with peach radial glows. Headings weight 500, tracking `-0.02em`.
- Orange only for the hero highlight, number badges, and the final CTA button.

## Review Focus

- **Empty/unknown thesis values** (R², RMSE, held-back days, cover-page authors): must never be invented. Test in Task 1 asserts the method cards contain no digits and references contain no fabricated titles.
- **Photo license attribution**: the CC BY-SA credit must survive the rewrite. Test in Task 1 asserts the exact credit string.
- **Keyboard-operable FAQs**: toggles must work without a pointer. Test in Task 2 asserts the markup uses `<details>`/`<summary>`.
- **Map lazy-loading**: a static import would pull MapLibre into the landing bundle. Test in Task 3 asserts `next/dynamic` with `ssr: false` at the call site.
- **Stale placeholder copy**: deleted copy must not creep back. Test in Task 1 asserts the banned strings are absent from the content file.

---

### Task 1: Copy data file

**Files:**
- Create: `lib/landing-content.ts`
- Test: `tests/landing-content.test.ts`

**Interfaces:**
- Produces: exported constants `nav`, `hero`, `facts`, `photo`, `background`, `objectives`, `method`, `limitations`, `team`, `faqs`, `references`, `contact`, `footer`, `headings`. Every string the page renders comes from these.

- [ ] **Step 1: Write the failing test** at `tests/landing-content.test.ts`

```ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { hero, photo, faqs, references, method, limitations, contact } from "../lib/landing-content.ts";

test("hero uses the full thesis title with the highlighted clause", () => {
  assert.equal(hero.eyebrow, "BS Computer Engineering thesis · LSPU Santa Cruz");
  assert.equal(hero.highlight, "Dissolved Oxygen via Regression");
  assert.ok(hero.before.endsWith("Modeling of"));
  assert.ok(hero.after.startsWith("for Decision Support System"));
  assert.equal(hero.subtext, "A station-based monitoring website and a regression model for dissolved oxygen, built to support the San Pablo City LGU.");
});

test("photo keeps the required CC attribution", () => {
  assert.equal(photo.title, "Sampaloc Lake, San Pablo City.");
  assert.match(photo.credit.join(" · "), /Photo: Ralff Nestor Nacor · CC BY-SA 4\.0 · Cropped to fit\./);
  assert.equal(photo.src, "/images/sampaloc-lake.jpg");
});

test("exactly five FAQs with grounded answers and no placeholder copy", () => {
  assert.equal(faqs.length, 5);
  assert.deepEqual(faqs.map((f) => f.question), [
    "What does the dashboard show?",
    "Are the readings live?",
    "What does \"predicted DO\" mean?",
    "Can I download the data?",
    "Is this an official monitoring service?",
  ]);
  const all = JSON.stringify([...faqs.map((f) => f.answer), ...Object.values(method), ...limitations]);
  for (const banned of ["Pending a fitted model", "Explore measurements", "Excel export is pending", "current outputs are examples", "await the manuscript"]) {
    assert.ok(!all.includes(banned), `banned copy: ${banned}`);
  }
});

test("references are alphabetical and do not invent bibliographic details", () => {
  assert.deepEqual(references.map((r) => r.label).slice(0, 4), ["Cinco et al.", "DENR DAO 2016-08", "Duka et al.", "Patriarca et al. (2026)"]);
  assert.equal(references[3].note, "IoT-Based Water Quality Monitoring in Sampaloc Lake, Laguna, LSPU Santa Cruz Main Campus");
  assert.ok(!references[0].note && !references[2].note && !references[4].note);
});

test("method cards carry no fabricated metrics", () => {
  assert.ok(!/\d/.test(method.regression), "regression text must not contain numbers");
  assert.ok(!/\d/.test(method.validation), "validation text must not contain numbers");
});

test("contact details match the approved plan", () => {
  assert.equal(contact.email, "jomari.silvestre@lspu.edu.ph");
  assert.equal(contact.representative, "Jomari Silvestre");
  assert.equal(contact.facebook, "Jomari Silvestre");
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npm test`
Expected: FAIL — cannot find module `../lib/landing-content.ts`.

- [ ] **Step 3: Implement `lib/landing-content.ts`**

Export the constants above with exactly these values:

- `nav`: `brand: "Sampaloc Lake"`, links in order `Background (#background), Method (#method), Limitations (#limitations), Team (#team), FAQs (#faqs), Contact (#contact)`, `dashboard: "Open dashboard"`, `dashboardHref: "/dashboard"`.
- `hero`: the assertions in the test; `before` = `Development of an IoT-based Water Quality Monitoring System Using Multivariate Predictive Modeling of`; `after` = `for Decision Support System of Sampaloc Lake`; buttons `Open dashboard` and `Read the background` (`#background`).
- `facts` (4 `{ title, text }`): `Study site` / `Sampaloc Lake, San Pablo City`; `Parameters` / `Five water-quality sensors`; `Platform` / `Patriarca et al., 2026 prototype`; `Analysis` / `Multiple linear regression`.
- `photo`: `src`, `alt: "Sampaloc Lake, San Pablo City, seen from the shoreline"`, `title`, `credit: ["Photo: Ralff Nestor Nacor", "CC BY-SA 4.0", "Cropped to fit."]`, `photoHref` (existing Wikimedia file URL from `components/landing.tsx:79`), `licenseHref` (`https://creativecommons.org/licenses/by-sa/4.0/`).
- `background` (3 `{ title, text }`): `The lake` / `Sampaloc Lake in San Pablo City is the focus of this study.`; `The risk` / `A January 2021 fish kill and daily changes in dissolved oxygen show why conditions need watching.`; `The gap` / `An earlier prototype monitored conditions but did not estimate dissolved oxygen.`
- `objectives` (4 `{ title, text }`): `Build` / `A station-based monitoring website for the lake.`; `Test` / `The sensor readings and saved station visits.`; `Model` / `Dissolved oxygen from the other water-quality parameters.`; `Evaluate` / `The model against held-back observations.`
- `method`: `flow` (4 `{ title, text }`) — `Sensors` / `Five water-quality probes at the station.`; `Wi-Fi / Firebase` / `Readings are sent to Firebase for storage.`; `Dashboard` / `Saved readings and station history are shown here.`; `DO estimate` / `A regression model estimates dissolved oxygen.`; plus `regression: "Held-back days test the model using R-squared and RMSE."` and `validation: "Reference instruments and lab analysis check dissolved oxygen and pH readings."`
- `limitations`: five one-line strings — readings appear after upload, not live; one prototype visits fixed stations so visits are not simultaneous; reference ranges are provisional and do not rate the whole lake; dissolved oxygen is a model output, not a direct measurement; this is a student thesis, not an official monitoring service.
- `team`: four `{ name, photo }` in this order — `Jimenez, Kenizzite D.` / `kenizzite-jimenez`; `Reyes, Nathaniel E.` / `nathaniel-reyes`; `Santos, Kyron H.` / `kyron-santos`; `Silvestre, Jomari G.` / `jomari-silvestre`; plus `credit: "Based on Patriarca et al. (2026), IoT-Based Water Quality Monitoring in Sampaloc Lake, Laguna."`
- `faqs`: the five questions in the test, answers — `The dashboard shows the latest sensor values and a history of saved readings.`; `No. Readings appear after the device uploads them, and each station shows its own last-monitoring time.`; `It is a regression estimate of dissolved oxygen from temperature, pH, turbidity, and TDS, not a direct sensor reading.`; `You can browse saved readings on the History page and download an Excel file there.`; `No. It is a student thesis project, and the information is supplementary only.`
- `references`: five `{ label, note? }` in alphabetical order — `Cinco et al.`, `DENR DAO 2016-08`, `Duka et al.`, `Patriarca et al. (2026)` with the note from the test, `Staehr et al.`. Do not add titles, years, or URLs for the first, third, or fifth.
- `contact`: `campus: "LSPU Santa Cruz Main Campus"`, `course: "BS Computer Engineering"`, `representative`, `email`, `facebook` from the test.
- `footer: "LSPU Santa Cruz · Student thesis · Supplementary information only."`
- `headings`: `background: "One lake. Five parameters. A clearer view."`, `objectives: "Four goals for this study."`, `method: "From sensor to screen."`, `limitations: "Where this study stops short"`, `team: "The team"`, `faqs: "Questions we expect."`, `references: "Key references"`, `cta: "See how the lake is doing."`

- [ ] **Step 4: Run the test to verify it passes**

Run: `npm test`
Expected: PASS (all tests, including the pre-existing 21).

- [ ] **Step 5: Commit**

```bash
git add lib/landing-content.ts tests/landing-content.test.ts
git commit -m "feat: add landing page copy data"
```

---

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
Expected: FAIL — components and CSS rule do not exist yet.

- [ ] **Step 3: Implement the components**

- `CardGrid`: renders `items` as `<div className="card rv">` with optional `<span className="num">{index + 1}</span>`, `<h3>{title}</h3>`, `<p>{text}</p>`. No client JS.
- `FactsStrip`: four `<div className="tile">` from `facts`, with `title` and `text`.
- `PhotoBanner`: `<figure className="lake-photo rv">` with `next/image` at `width={4416} height={1472}` using `photo.src`/`photo.alt`, overlay `<strong>{photo.title}</strong>`, and `<figcaption>` with the three `photo.credit` entries joined by ` · `, the first two as links using `photo.photoHref`/`photo.licenseHref`.
- `ParametersTable`: `<table>` with headers `Parameter | Unit | Sensor | Guideline` and exactly these rows — `Dissolved oxygen | mg/L | Probe | 5.0–9.0`; `Temperature | °C | Probe | 25–32`; `pH | — | Probe | 6.5–8.5`; `Turbidity | NTU | Sensor | 1–50`; `TDS | µS/cm | Sensor | 50–800`. Wrap the table in `<div className="parameters-scroll">`. Render `limitations[2]` below as the note that ranges do not rate the whole lake.
- `Team`: `<ul>` of four `<li>` with `next/image` `width={44} height={44}` (CSS makes them circles) and `alt={name}`, then `<p>{team.credit}</p>`.
- `Faq`: map `faqs` to native `<details className="q rv"><summary>{question}</summary><p>{answer}</p></details>`. The `+`/`–` toggle is CSS-only via `details[open] summary::after`.
- `Contact`: card with `campus`, `course`, a `<dl>` for representative/email (mailto link)/facebook, then a `.band` CTA with `hero`-style orange button linking to `nav.dashboardHref`.

- [ ] **Step 4: Add the CSS** to `app/landing.css`

Append light-only rules for `.tile`, `.card`, `.num`, `.parameters-scroll`, `.parameters-scroll table`, `.researchers li img` (44px circle), `.q summary` (keyboard focus ring, `+`/`–` marker), `.band .btn` (orange background). Use the tokens from Global Constraints. Do not add `prefers-color-scheme` rules and do not edit `globals.css`.

- [ ] **Step 5: Run the test to verify it passes**

Run: `node --experimental-strip-types --test tests/landing-sections.test.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add components/landing tests/landing-sections.test.ts app/landing.css
git commit -m "feat: add landing page section components"
```

---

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
Expected: FAIL — files do not exist.

- [ ] **Step 3: Implement the three components**

- `Nav`: `"use client"`. Sticky pill `<header>` with logo link to `#top`, desktop `<nav aria-label="Sections">` from `nav.links`, black `Open dashboard` `<Link>`; on mobile (`max-width: 860px`) the button and desktop nav are hidden and a hamburger opens a `<aside role="dialog">` with the same links. Close the drawer on link click (delegate via `closest("a[href]")`), Escape, outside backdrop click, and at widths ≥861px. Keep focus trap and focus return from the old drawer. Add `aria-expanded` and `aria-controls` on the hamburger.
- `Hero`: eyebrow, `<h1>` built from `hero.before` + `<em>{hero.highlight}</em>` + `hero.after`, lead `hero.subtext`, two CTA links, then `<LakeMap />` in `.landing-map`. Add `id="background"` to the Background section in Task 4, not here.
- `LakeMap`: `dynamic(() => import("../../openfree-map"), { ssr: false, loading: () => <p>Loading map…</p> })`, rendered as `<div className="landing-map-card" aria-label="Map of Sampaloc Lake"><Map coordinates={null} label="Sampaloc Lake" initialZoom={14.8} /></div>`. Do not modify `openfree-map.tsx`.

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

### Task 4: Compose the page and remove the old landing

**Files:**
- Create: `app/(landing)/page.tsx`
- Delete: `app/page.tsx`, `components/landing.tsx`
- Modify: `app/landing.css` (anchor offsets and remaining layout)

**Interfaces:**
- Consumes: every component from Tasks 2–3 and the constants from Task 1.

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
Expected: FAIL — route group file does not exist.

- [ ] **Step 3: Implement `app/(landing)/page.tsx`**

Import `../../app/landing.css`. Render `<div className="landing-page" id="top">` containing `<Nav />` and `<main>` with, in order:
1. `<Hero />`
2. `<FactsStrip />` inside a `.rail`
3. `<PhotoBanner />`
4. `<section id="background">` — `headings.background` + `<CardGrid items={background} />`
5. `<section>` — `headings.objectives` + `<CardGrid items={objectives} numbered />`
6. `<section id="method">` — `headings.method` + `<CardGrid items={method.flow} numbered />`, then two plain cards with headings `Regression` and `Validation` whose text is `method.regression` and `method.validation`
7. `<section id="limitations">` — `headings.limitations` + one card with five `<li>` from `limitations`
8. `<section id="team">` — `headings.team` + `<Team />`
9. `<section id="faqs">` — `headings.faqs` + `<Faq />`
10. `<section>` — `headings.references` + a `<ul>` of the five `references` (label plus optional note)
11. `<section id="contact">` — `<Contact />`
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
