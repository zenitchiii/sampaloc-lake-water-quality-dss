# Task 2 report — Presentational section components

Status: DONE

Commit: `3d3f14c feat: add landing page section components`

## What I implemented

Seven default-exported, purely presentational **server components** under `components/landing/`:

- `CardGrid.tsx` — `items: { title: string; text: string }[]`, optional `numbered?: boolean`; renders a fragment of `<div className="card rv">` cards with optional `<span className="num">{index + 1}</span>`, `<h3>{title}</h3>`, `<p>{text}</p>`. No client JS.
- `FactsStrip.tsx` — four `<div className="tile">` entries from `facts` (`<small>` title, `<b>` text, matching the existing rail CSS).
- `PhotoBanner.tsx` — `<figure className="lake-photo rv">` with `next/image` at `width={4416} height={1472}` using `photo.src` / `photo.alt`, `<div className="photo-caption"><strong>{photo.title}</strong></div>` overlay, and a `<figcaption>` rendering `photo.credit[0]` and `[1]` as links (`photo.photoHref`, `photo.licenseHref`; `target="_blank" rel="noopener noreferrer"`) separated by ` · ` from `photo.credit[2]`. The rendered credit text is exactly `Photo: Ralff Nestor Nacor · CC BY-SA 4.0 · Cropped to fit.`
- `ParametersTable.tsx` — local `rows` constant with the five exact rows (`Dissolved oxygen | mg/L | Probe | 5.0–9.0`, `Temperature | °C | Probe | 25–32`, `pH | — | Probe | 6.5–8.5`, `Turbidity | NTU | Sensor | 1–50`, `TDS | µS/cm | Sensor | 50–800`), headers `Parameter | Unit | Sensor | Guideline` with `scope="col"`, wrapped in `<div className="parameters-scroll">`; `limitations[2]` rendered below as the note that ranges do not rate the whole lake.
- `Team.tsx` — `<div className="researchers"><ul>` with four `<li>`, `next/image` `width={44} height={44}` from `/images/team/${photo}.webp` with `alt={name}`, then `<p>{team.credit}</p>`.
- `Faq.tsx` — maps `faqs` to native `<details className="q rv"><summary>{question}</summary><p>{answer}</p></details>`. No `useState`, no `"use client"` — keyboard toggling is browser-native.
- `Contact.tsx` — card with `contact.campus` / `contact.course`, `<dl className="contact-details">` for representative, email (`mailto:` link) and facebook; then a `.band` CTA with `<h2>{headings.cta}</h2>` (controller ruling) and an orange `.btn` `<Link href={nav.dashboardHref}>{nav.dashboard}</Link>`.

All imports come from `../../lib/landing-content` (Task 1), plus `next/image` and `next/link`. No invented thesis copy, no new dependencies, no firmware / `globals.css` / font changes.

## CSS added (`app/landing.css`, appended only)

Light-only, scoped under `.landing-page`, using the Global Constraints tokens: `.tile` (22px radius, 1px `#ecdfd5`, no legacy inset shadow), `.card`, `.num`, `.parameters-scroll` (written compactly as `.landing-page .parameters-scroll{overflow-x:auto;...}` so the brief's regex matches), `.parameters-scroll table` / `th` / `td`, `.note`, `.researchers li img` (44px circle), `.q summary` (flex row, no native marker, keyboard `:focus-visible` ring, CSS-only `+` marker), `details[open].q summary::after` (`–` marker), `.band .btn` (orange `#ff7a2f`). No `prefers-color-scheme` rules added.

## TDD evidence

**RED — Step 2** (before any component or CSS existed):

```
> node --experimental-strip-types --test tests/landing-sections.test.ts
✖ FAQs use native details/summary so keyboard toggling works (1.2645ms)
✖ parameters table scrolls horizontally inside its card (3.7272ms)
ℹ tests 2
ℹ suites 0
ℹ pass 0
ℹ fail 2
...
Error: ENOENT: no such file or directory, open '...\components\landing\Faq.tsx'
AssertionError [ERR_ASSERTION]: The input did not match the regular expression /\.parameters-scroll\{[^}]*overflow-x:\s*auto/
Exit code: 1
```

**GREEN — Step 5** (after implementation):

```
> node --experimental-strip-types --test tests/landing-sections.test.ts
✔ FAQs use native details/summary so keyboard toggling works (1.4294ms)
✔ parameters table scrolls horizontally inside its card (0.5186ms)
ℹ tests 2
ℹ suites 0
ℹ pass 2
ℹ fail 0
ℹ duration_ms 144.4961
```

## Final verification (run once, before commit)

```
> npm test
ℹ tests 29
ℹ pass 29
ℹ fail 0
ℹ duration_ms 789.3021
```

27 pre-existing tests + 2 new structural tests all pass. Only benign output: the Node `ExperimentalWarning: SQLite is an experimental feature...` from the existing station-history tests.

```
> npm run typecheck
> tsc --noEmit
```
No output, exit 0.

## Files changed

Created:
- `components/landing/CardGrid.tsx`
- `components/landing/FactsStrip.tsx`
- `components/landing/PhotoBanner.tsx`
- `components/landing/ParametersTable.tsx`
- `components/landing/Team.tsx`
- `components/landing/Faq.tsx`
- `components/landing/Contact.tsx`
- `tests/landing-sections.test.ts` (verbatim from the brief)

Modified:
- `app/landing.css` (17 appended lines)

Not staged / not touched: pre-existing `next-env.d.ts` modification, untracked `.superpowers/` and `docs/` (task/plan harness files). Git printed harmless LF→CRLF normalization warnings for the new files on commit.

## Self-review findings

- **Completeness:** every component from the brief's interface list exists with the specified class names, elements, values and default exports; the two structural tests are real assertions (native `<details>`/`<summary>` with no `useState`; CSS `overflow-x: auto` inside a compact `.parameters-scroll{...}` rule), not tautologies.
- **Server-only:** no `"use client"`, no hooks, no event handlers in any of the seven components.
- **YAGNI:** no wrappers, options or helpers beyond the brief. I skipped a parameter-table heading because no approved copy exists for one; Task 4 can supply a section heading if needed.
- **Cascade checked:** appended rules intentionally override earlier landing CSS (tile radius 14px→22px and inset shadow removed, team photos 56px→44px, card radius 18px→22px). The `details[open].q summary::after` selector has higher specificity than the base `::after` rule, so `–` actually replaces `+`.
- **Credit and data integrity:** the five guideline rows and all public strings come from the brief / Task 1 constants; nothing invented, no firmware touched.

## Concerns / handoff notes

1. `app/landing.css` still contains the old JS-driven FAQ CSS (`.q>button`, `.q.open .a`, `.a p`). It is now dead code but harmless; Task 4 may want to delete it during final CSS cleanup. I left it to keep this task's diff append-only.
2. `ParametersTable` is not named in Task 4's 12-step composition list. Whoever composes `app/(landing)/page.tsx` must decide where to mount it (it currently renders a `.card.parameters-card` with a `.note`).
3. I did not run `npm run build` or the 360/768/1280px manual viewport check — those belong to Task 4's verification step.
4. The pre-existing modified `next-env.d.ts` was left untouched and unstaged.

---

# Fix round 1 (review findings)

Commit: `e79b435 fix: address Task 2 review findings`

## What changed

1. **Finding 1 — FAQ answer padding.** Appended, inside the existing light-only "Section components" block in `app/landing.css`:
   `.landing-page .q p{padding:0 16px 16px;color:var(--mu)}`
   This restores the 16px horizontal inset the old `.a p` rule provided, so an opened `<details>` answer lines up with its `<summary>`. I did **not** delete the legacy `.q>button`, `.q.open>button span` or `.a` rules: a grep showed `components/landing.tsx:30` still renders exactly those classes, and that component is still live until Task 4 deletes it, so they are not unreferenced.

2. **Finding 2 — single source of truth for table copy.** Added a new `parameters` export to `lib/landing-content.ts` with five `{ parameter, unit, sensor, guideline }` objects using the controller's exact values (`Dissolved oxygen | mg/L | Probe | 5.0–9.0`, `Temperature | °C | Probe | 25–32`, `pH | — | Probe | 6.5–8.5`, `Turbidity | NTU | Sensor | 1–50`, `TDS | µS/cm | Sensor | 50–800`). `components/landing/ParametersTable.tsx` now imports `parameters` alongside `limitations` and maps over it; the local `rows` constant is gone. No other copy or export was modified.

3. **Regression tests added** to `tests/landing-sections.test.ts` (the two original tests remain verbatim):
   - `open FAQ answers are indented like their summaries` — asserts the new `.q p` padding rule exists in `app/landing.css`.
   - `parameter rows live in the shared copy file` — asserts the exact five objects in the new `parameters` export and that `ParametersTable.tsx` no longer contains a literal row value.

## Covering tests run — exact commands and output

```
> node --experimental-strip-types --test tests/landing-sections.test.ts
✔ FAQs use native details/summary so keyboard toggling works (4.8802ms)
✔ parameters table scrolls horizontally inside its card (0.8123ms)
✔ open FAQ answers are indented like their summaries (1.1444ms)
✔ parameter rows live in the shared copy file (2.4179ms)
ℹ tests 4
ℹ suites 0
ℹ pass 4
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 286.1573
```

```
> npm test
ℹ tests 31
ℹ suites 0
ℹ pass 31
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 1187.5581
```
(31 = 27 pre-existing + the 2 original Task 2 tests + 2 new fix tests; only benign output is the Node `ExperimentalWarning: SQLite is an experimental feature...`.)

```
> npm run typecheck
> tsc --noEmit
```
No output, exit 0.

## Fix-round self-review / concerns

- Both findings are fixed at the root: padding is restored in CSS, table copy is now in the single copy module; neither fix adds dependencies or client JS.
- The two added tests are real assertions against rendered-source evidence and exact data, not tautologies.
- The legacy FAQ CSS was deliberately kept (still referenced by the old landing component); Task 4 should delete it together with `components/landing.tsx`.
- No build or manual viewport check was run in this fix round; those remain Task 4 verification steps.
