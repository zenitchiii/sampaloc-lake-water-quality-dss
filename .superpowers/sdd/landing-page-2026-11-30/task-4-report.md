# Task 4 report — Compose the page and remove the old landing

Status: DONE_WITH_CONCERNS (minor review notes below; all verification gates pass)

## What I implemented

- Added `tests/landing-page.test.ts` exactly as specified in the brief (3 structural tests).
- Created `app/(landing)/page.tsx`, a server component with root `<div className="landing-page" id="top">`, `<Nav />`, and `<main><div className="wrap">…</div></main>`.
  - Sections in order: Hero → facts `.rail` (two `.track` copies of `FactsStrip`, second `aria-hidden`, so the existing marquee animation loops) → PhotoBanner → Background (`#background`) → Objectives → Parameters → Method (`#method`) → Limitations (`#limitations`) → Team (`#team`) → FAQs (`#faqs`) → References → Contact (`#contact`) → footer.
  - Background/objectives/method use `CardGrid`; Method adds the two plain Regression/Validation cards; Limitations renders five `<li>`; References renders label + optional note from the copy data; `Contact` supplies the CTA band/`headings.cta`.
  - The parameters section is included per the design spec's 14-section list (spec item 7) and the controller's list of ready components; the brief's step 3 enumerated it. Its only label reuses `facts[1].title` so no new copy was invented. This yields 14 sections including Nav and Footer.
- Updated `app/landing.css`: smooth anchor scrolling with `scroll-padding-top` on `html` and `.landing-page` (plus 96px override at <=860px), main white panel radius changed to 28px, h2 tracking `-0.02em`, and new layout rules for `.method-notes`, `.limitations-list`, `.reference-list`, `.parameters-section .eyebrow`, plus a <=740px single-column method fallback. No `globals.css` change; still light-only.
- Deleted `app/page.tsx` and `components/landing.tsx`.
- Removed all dead legacy FAQ CSS (`.q>button`, `.q>button span`, `.q.open>button span`, `.a`, `.q.open .a`, `.a>div`, `.q.open .a>div`, `.a p`) while keeping `.q`, the new `.q summary` rules, and the Task 2 `.q p{padding:0 16px 16px}` fix.
- Committed: `e8fee6d feat: rebuild landing page with thesis sections`.

## TDD evidence

RED — before implementation, `node --experimental-strip-types --test tests/landing-page.test.ts` exited 1:

```
✖ route group owns / and the old landing component is gone (16.7422ms)
✖ page composes all fourteen sections in order (0.3537ms)
✔ anchor scrolling clears the sticky nav (0.5839ms)
ℹ tests 3
ℹ suites 0
ℹ pass 1
ℹ fail 2
```

(`app/(landing)/page.tsx` missing; ENOENT in the second test. The CSS assertion already passed because an earlier task had added `scroll-padding-top` to `.landing-page`.)

GREEN — after implementation and deletion of the old files:

```
✔ route group owns / and the old landing component is gone (1.5122ms)
✔ page composes all fourteen sections in order (0.4595ms)
✔ anchor scrolling clears the sticky nav (0.6878ms)
ℹ tests 3
ℹ pass 3
ℹ fail 0
```

## Verification commands and outputs

`npm test` (after implementation) — 39 tests, 39 pass, 0 fail (baseline before Task 4 was 36):

```
> sampaloc-lake-water-quality-dss@1.0.0 test
> node --experimental-strip-types --test tests/*.test.ts
...
✔ route group owns / and the old landing component is gone (3.0214ms)
✔ page composes all fourteen sections in order (0.7604ms)
✔ anchor scrolling clears the sticky nav (0.832ms)
ℹ tests 39
ℹ suites 0
ℹ pass 39
ℹ fail 0
```

`npm run typecheck` — first attempt failed before `next build` regenerated route types:

```
.next/types/validator.ts(126,39): error TS2307: Cannot find module '../../app/page.js' or its corresponding type declarations.
.next/types/validator.ts(134,69): error TS2344: Type '__InvalidParamMatchingKeys' does not satisfy the constraint 'never'.
```

Cause: stale generated `.next/types/validator.ts` still referenced the deleted flat `app/page.tsx` (dev server had not regenerated it). After `npm run build`, the same command is clean:

```
> sampaloc-lake-water-quality-dss@1.0.0 typecheck
> tsc --noEmit
```

`npm run build` — passed; `/` is still a route:

```
▲ Next.js 16.4.6 (Turbopack)
✓ Compiled successfully in 8.6s
  Running TypeScript ...
  Finished TypeScript in 7.6s ...
✓ Generating static pages using 3 workers (6/6) in 427ms
Route (app)
┌ ○ /
├ ○ /_not-found
├ ƒ /api/firebase/reading
├ ƒ /api/history
├ ƒ /api/history/export
├ ƒ /dashboard
├ ƒ /dashboard/history
├ ƒ /dashboard/prediction
└ ƒ /dashboard/regression
```

Dev-server smoke check: `GET http://127.0.0.1:3000/` returned 200 and HTML contained `id="top"`, all six anchor ids, `Regression`, `Validation`, `Key references`, and the photo credit.

## Viewport check

Performed — headless Microsoft Edge (Chromium) with same-origin iframes sized 360 / 768 / 1280 CSS px against the live dev server. A temporary `public/__probe.html` was created for measurement and deleted before the commit. Results:

| width | clientWidth / scrollWidth | hamburger | map controls / attribution | photo credit | menu opens / Escape closes / backdrop closes | FAQ toggles |
|-------|---------------------------|-----------|----------------------------|--------------|-----------------------------------------------|-------------|
| 360   | 345 / 345                 | visible   | 2 / yes                    | visible      | yes / yes / yes                               | yes         |
| 768   | 753 / 753                 | visible   | 2 / yes                    | visible      | yes / yes / yes                               | yes         |
| 1280  | 1265 / 1265               | hidden    | 2 / yes                    | visible      | yes / yes / yes                               | yes         |

`clientWidth === scrollWidth` at every width → no horizontal document scroll. The only elements extending past the viewport are the `.track`/`.tile` children of `.rail`, which is `overflow:hidden` by design. FAQ toggling was verified with a synthetic click on `<summary>`; keyboard operability comes from native `<details>/<summary>` markup (a trusted Enter/Space key event cannot be synthesized from the probe). This was a headless browser check, not a human visual review.

## Files changed

- Created: `app/(landing)/page.tsx`, `tests/landing-page.test.ts`
- Deleted: `app/page.tsx`, `components/landing.tsx`
- Modified: `app/landing.css`
- Also included in the commit by the brief's `git add -A`: the pre-existing untracked `.superpowers/sdd/landing-page-2026-11-30/*` harness artifacts and `docs/superpowers/{plans,specs}/*`. No dashboard, firmware, font, or dependency files were changed.

## Self-review findings / concerns

1. The brief's step 3 omits the Parameters table, but the design spec lists it as section 7 and the controller listed `ParametersTable` as ready to compose. I included it; if the controller wants the brief's literal 12-item list, remove that section (the structural test still passes either way).
2. The `Regression`/`Validation` card headings are literal strings, as the brief explicitly names them; they are not keys in `headings`. No other visible copy is hardcoded.
3. `html{scroll-behavior:smooth;scroll-padding-top:...}` lives in `landing.css`, so it applies globally once that stylesheet is loaded (e.g. after client navigation to `/dashboard`). It only affects anchor scrolling and does not touch `globals.css` or dashboard appearance.
4. Typecheck required a build first because generated route types were stale after deleting `app/page.tsx`; final state is clean. A fresh checkout should not hit this.
5. The commit bundles the harness/spec artifacts because the brief mandated `git add -A`; this is not site code.
6. Skipped: real-manual viewport inspection in a full browser UI and trusted-keyboard FAQ activation; headless checks and native `<details>` semantics cover both behaviors structurally.

---

## Round 1 fix (review findings)

Applied both rulings, no other changes:

- `lib/landing-content.ts`: added `headings.regression: "Regression"` and `headings.validation: "Validation"`.
- `app/(landing)/page.tsx`: lines 57/61 now render `{headings.regression}` / `{headings.validation}` instead of literal strings; the `method.regression` / `method.validation` paragraph text is unchanged.
- `app/landing.css`: removed the dead `.landing-page .rv[data-revealed="true"]` animation rule and its companion `@keyframes landing-box-rail`. No client reveal JS was added.
- Confirmed no remaining `data-revealed` or `landing-box-rail` references; the only `Regression`/`Validation` strings in the page source are copy-constant references:

```
57: <h3>{headings.regression}</h3>
58: <p>{method.regression}</p>
61: <h3>{headings.validation}</h3>
62: <p>{method.validation}</p>
```

Covering tests/commands and outputs after the fix:

```
> node --experimental-strip-types --test tests/landing-page.test.ts
✔ route group owns / and the old landing component is gone
✔ page composes all fourteen sections in order
✔ anchor scrolling clears the sticky nav
ℹ tests 3, pass 3, fail 0
```

```
> npm test
> node --experimental-strip-types --test tests/*.test.ts
...
✔ hero uses the full thesis title with the highlighted clause
✔ exactly five FAQs with grounded answers and no placeholder copy
✔ method cards carry no fabricated metrics
✔ route group owns / and the old landing component is gone (36.7572ms)
✔ page composes all fourteen sections in order (3.2641ms)
✔ anchor scrolling clears the sticky nav (7.1727ms)
ℹ tests 39
ℹ suites 0
ℹ pass 39
ℹ fail 0
```

```
> npm run typecheck
> tsc --noEmit
```

(exit 0, no diagnostics)

```
> npm run build
> next build
✓ Compiled successfully in 3.0s
  Running TypeScript ...
  Finished TypeScript in 5.8s ...
✓ Generating static pages using 3 workers (6/6) in 340ms
Route (app)
┌ ○ /
...
```

(exit 0; `/` still present. This time typecheck passed without a rebuild first, because generated route types were current.)

Commit: staged only `lib/landing-content.ts`, `app/(landing)/page.tsx`, `app/landing.css`, and this report file (no `git add -A`).
