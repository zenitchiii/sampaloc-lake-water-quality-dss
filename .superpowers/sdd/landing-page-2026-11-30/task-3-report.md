# Task 3 report — Navigation, hero, and lazy-loaded map

Status: DONE (with minor notes below)

Commit: `65f4e53 feat: add landing nav, hero, and lazy map`

## Implemented

- `components/landing/Nav.tsx` (client component):
  - Sticky pill `<header className="top">` with logo `<Link href="#top">`, desktop `<nav aria-label="Sections">` built from `nav.links`, black `<Link className="btn tb" href={nav.dashboardHref}>` dashboard button, and mobile hamburger `.mb` with `aria-expanded`, `aria-controls="sb"`, and `aria-label`.
  - Mobile drawer `<aside className="sb" role="dialog" aria-modal aria-label="Site menu">` reusing the same `nav.links` data (with `--i` stagger vars), plus existing `.sh`/`.cl` header and close button, and `.bd` backdrop.
  - Closes on delegated link click (`.closest("a[href]")`), Escape, backdrop click, and at viewport widths >= 861px via `matchMedia("(min-width: 861px)")`.
  - Carries over the old drawer's focus behavior: focuses the close button on open, traps Tab/Shift+Tab among drawer `button, a[href]`, returns focus to the hamburger on close/unmount (`preventScroll: true`), locks document scroll, and makes the header wrap plus `.landing-page main/footer` inert while open (restores their prior `inert` state and the previous overflow on close).
- `components/landing/Hero.tsx` (server component): eyebrow, full thesis `<h1>` from `hero.before` + `<em>{hero.highlight}</em>` + `hero.after`, lead from `hero.subtext`, the two CTA `<Link>`s from `hero.buttons` (first black, second `.alt`), then `<div className="landing-map"><LakeMap /></div>`. No `id="background"` here (Task 4 owns it).
- `components/landing/LakeMap.tsx` (client component): `dynamic(() => import("../openfree-map"), { ssr: false, loading: () => <p>Loading map…</p> })`, rendered as `<div className="landing-map-card" aria-label="Map of Sampaloc Lake"><Map coordinates={null} label="Sampaloc Lake" initialZoom={14.8} /></div>`. `openfree-map.tsx` was not modified; its NavigationControl (zoom + compass) and MapLibre attribution remain intact.
- `tests/landing-shell.test.ts`: the three structural tests from the brief.
- `app/landing.css`: appended `.landing-map-card` rules (`aspect-ratio:4/3`, `1px solid #ecdfd5`, `border-radius:24px`, overflow hidden) and overrides so the inner map view/canvas fill the card instead of keeping their 640/392 aspect. Existing `.top`, `.mb`, `.sb`, `.bd`, `.menu-open`, and `@media (max-width:860px)` rules were left as-is; they already provide the mobile drawer styling and hidden desktop dashboard button. `app/globals.css` untouched; no new dependencies.

## TDD evidence

RED — `node --experimental-strip-types --test tests/landing-shell.test.ts` before implementation:

```
✖ map is dynamically imported with SSR disabled (1.2326ms)  → ENOENT components/landing/LakeMap.tsx
✖ mobile menu closes on link click and Escape (0.3164ms)    → ENOENT components/landing/Nav.tsx
✔ nav hides the desktop dashboard button on mobile (0.6716ms) [CSS media query already existed]
tests 3 / pass 1 / fail 2, exit code 1
```

GREEN — same command after implementation:

```
✔ map is dynamically imported with SSR disabled (1.7443ms)
✔ mobile menu closes on link click and Escape (0.5312ms)
✔ nav hides the desktop dashboard button on mobile (0.4808ms)
tests 3 / pass 3 / fail 0
```

## Verification

- `npm test`: 34 tests, 34 pass, 0 fail (31 pre-existing + 3 new). Only output noise is the pre-existing Node `ExperimentalWarning: SQLite is an experimental feature`.
- `npm run typecheck`: `tsc --noEmit` clean, no diagnostics.
- `git status --short` after commit shows only pre-existing unrelated changes (`M next-env.d.ts`, untracked `.superpowers/`, `docs/`); none were staged or committed.
- `npm run build` was not run — Task 4 owns full-page verification; typecheck confirms the dynamic import path resolves.

## Self-review

- Completeness: all three components default-exported; Nav consumes only `nav`, Hero only `hero`, LakeMap uses the unchanged map component. No hardcoded thesis copy in components; the only literals are structural ARIA labels specified by the brief.
- YAGNI: no options, wrappers, or config added. Reused the existing `.top/.mb/.sb/.bd/.menu-open` CSS and the old drawer's behavior verbatim where applicable. The inert handling for `main`/`footer` is the minimum needed to keep the drawer modal now that those elements live in Task 4's page rather than in the Nav component.
- Quality: focus trap covers both Tab directions from the first/last control; focus is seeded on the close button; focus return uses `preventScroll` so clicking a section link does not yank the viewport back to the top; scroll lock and `inert` are restored to their previous values on cleanup.
- Accessibility: visible focus ring comes from the existing `.landing-page :focus-visible` rule; hamburger has `aria-expanded`/`aria-controls`; dialog has `role="dialog"`, `aria-modal`, and `aria-label`; backdrop is `aria-hidden`; all close paths implemented; map canvas keeps its own `role="region"` and aria-label from `openfree-map.tsx`.

## Concerns / notes

1. The brief contains a path inconsistency for `LakeMap`: the Interfaces section says `import("../openfree-map")`, while Step 3 says `import("../../openfree-map")`. From `components/landing/LakeMap.tsx`, `../../openfree-map` would resolve to the repository root and fail; I used `../openfree-map`, which matches the Interfaces line and typechecks cleanly.
2. The brief's tests are purely structural, so they do not exercise the drawer at runtime (clicks, Escape, Tab trap, focus return, resize). Those behaviors were ported from the previously working drawer in `components/landing.tsx`; the controller's review may want a later behavioral check in Task 4's manual viewport pass.
3. Per the brief's literal markup, the `.landing-map-card` wrapper has `aria-label` but no `role`; the accessible name is therefore not exposed as a landmark. The inner map canvas still provides `role="region"` with its own label, so map accessibility is not lost. Adding `role="region"` would be a trivial follow-up if desired.
4. The dynamic loading fallback is the brief-literal unstyled `<p>Loading map…</p>`. It appears only during chunk fetch; no extra CSS was added for it.

---

# Round 1 fix report

## Findings fixed

1. **Critical — mobile drawer never became visible.** `Nav` now toggles the page-level class that the existing CSS uses to reveal the drawer and backdrop:
   - On open: `const root = document.querySelector<HTMLElement>(".landing-page"); root?.classList.add("menu-open");`
   - In the effect cleanup (every close path, including Escape, link click, backdrop click, desktop resize, and unmount): `root?.classList.remove("menu-open");`
   - This reconnects the existing `.landing-page.menu-open .bd` / `.landing-page.menu-open .sb` rules (`app/landing.css:6`) to the extracted `Nav` without adding props, context, or CSS. Focus trap, focus return, scroll lock, `aria-*`, and `inert` handling are unchanged.
2. **Important — structural tests did not pin the open mechanism.** Added `mobile menu toggles the root class that reveals the drawer and backdrop` to `tests/landing-shell.test.ts`. It asserts that `Nav` queries `.landing-page`, calls `classList.add("menu-open")` and `classList.remove("menu-open")`, and that the CSS actually reveals `.sb` and `.bd` under `.landing-page.menu-open`. Also added `map wrapper exposes an accessible named region`.
3. **Minor (controller ruling) — map wrapper accessible name.** `LakeMap` now renders `<div className="landing-map-card" role="region" aria-label="Map of Sampaloc Lake">`.

## Covering tests — TDD evidence

RED, before implementation (`node --experimental-strip-types --test tests/landing-shell.test.ts`):

```
✔ map is dynamically imported with SSR disabled
✔ mobile menu closes on link click and Escape
✔ nav hides the desktop dashboard button on mobile
✖ mobile menu toggles the root class that reveals the drawer and backdrop
  AssertionError: did not match /querySelector…\.landing-page…/
✖ map wrapper exposes an accessible named region
  AssertionError: did not match /role=["']region["']…aria-label=/
tests 5 / pass 3 / fail 2
```

An intermediate GREEN attempt failed only because the new regex did not tolerate the TypeScript generic on `querySelector<HTMLElement>(...)`; the assertion was corrected to `/querySelector(?:<[^>]+>)?\(\s*["']\.landing-page["']\s*\)/` — no production change was needed for that.

GREEN, after implementation (same command):

```
✔ map is dynamically imported with SSR disabled (2.3809ms)
✔ mobile menu closes on link click and Escape (0.5657ms)
✔ nav hides the desktop dashboard button on mobile (0.4824ms)
✔ mobile menu toggles the root class that reveals the drawer and backdrop (5.7928ms)
✔ map wrapper exposes an accessible named region (1.1556ms)
tests 5 / pass 5 / fail 0
```

Full verification:

- `npm test`: **36 tests, 36 pass, 0 fail** (was 34; two new covering tests). Output includes the pre-existing Node `ExperimentalWarning: SQLite is an experimental feature`, unrelated to this change. Covering tests in the output: `✔ mobile menu toggles the root class that reveals the drawer and backdrop`, `✔ map wrapper exposes an accessible named region`, plus the original `✔ mobile menu closes on link click and Escape`.
- `npm run typecheck`: `tsc --noEmit` clean, no diagnostics.

## Files changed in the fix

- `components/landing/Nav.tsx` — add/remove `menu-open` on `.landing-page` in the effect and its cleanup.
- `components/landing/LakeMap.tsx` — `role="region"` on the labelled wrapper.
- `tests/landing-shell.test.ts` — two new structural assertions.
- This report file — appended fix section.

No firmware, dashboard code, dependencies, `app/globals.css`, or Task 2 components were touched. Task 4 will supply the `.landing-page` root that `Nav` now toggles.

## Remaining concerns

- The covering tests remain structural (source assertions), as required by the reviewer; runtime drawer visibility still awaits Task 4's manual viewport check at 360/768/1280px.
- `Nav` finds the page root via `document.querySelector(".landing-page")` rather than a prop/context, so a future page must keep that class on its root (Task 4's plan already does). If no such root exists, the optional chaining makes the class toggle a no-op while the other behavior still works.
