# Landing Page Design — Sampaloc Lake Monitor

Date: 2026-11-30

## Intent and why

The thesis needs a public-facing landing page that presents the research in short, scannable cards while keeping the visual language that already exists: orange accent, rounded cards, pill navigation, peach background glows. The current page has placeholder/open-loop copy and a layout that does not match the thesis narrative. This work updates the page's content and structure without rebuilding what already works, and without touching the ESP32/Nano sketches.

## Goals

- Reorganize `/` into the 14 sections listed below, in order, using the supplied copy.
- Keep every named existing asset: MapLibre/OpenFreeMap map, lake photo + CC credit, Outfit font, four team photos.
- Keep all page copy in one data file so it can be edited without touching layout.
- Make the page work at 360px, 768px, and 1280px with no horizontal scroll, keyboard-accessible FAQ toggles, a working mobile hamburger menu, and visible focus states.
- Remove all placeholder copy.

## Non-goals / anti-goals

- No changes to `firmware/ESP/ESP.ino`, `firmware/nano/nano.ino`, or any firmware behavior.
- No changes to dashboard logic, API routes, data stores, or the model.
- No dark mode. Light mode only.
- No new dependencies. No new font family.
- Do not replace or re-crop the existing assets. Do not remove the photo credit.

## Constraints and decisions already made

- **Font:** Outfit only, using the existing self-hosted `/fonts/outfit-latin.woff2` via `@font-face` in `app/globals.css` and the preload link in `app/layout.tsx`. Do not switch to `next/font/google` — the human partner chose to keep the self-hosted file.
- **Map:** reuse `components/openfree-map.tsx` unchanged. Keep style `liberty`, center `[121.33, 14.079]`, `initialZoom={14.8}`, `pitch: 60`, `bearing: -20`, zoom/compass `NavigationControl`, and attribution. Wrap it in `next/dynamic` with `ssr: false` at the call site. Give the card `aria-label` on the map region (component already provides one).
- **Photo:** reuse `/images/sampaloc-lake.jpg`. Keep caption `Sampaloc Lake, San Pablo City.` and the exact credit line `Photo: Ralff Nestor Nacor · CC BY-SA 4.0 · Cropped to fit.`
- **Team photos:** reuse the four WebP files, rendered as 44px circles, `alt="Name"`, order: Jimenez, Kenizzite D. · Reyes, Nathaniel E. · Santos, Kyron H. · Silvestre, Jomari G.
- **TDS unit:** µS/cm (prototype ranges), decided by the human partner.
- **Turbidity / TDS ranges:** 1–50 NTU and 50–800 µS/cm — these are the values currently displayed and the ones in `lib/mock-data.ts`. The repo labels them provisional; there is no thesis file in the repo to verify against. See Open items.
- **"Live" wording:** readings appear after upload, with a last-monitoring time per station. The repo confirms one prototype moves between stations, so do not imply simultaneous or near-real-time sampling.
- **Dashboard route:** `/dashboard` (confirmed to exist).
- **Design tokens:** accent `#ff7a2f`, ink `#111`, muted `#5f5b57`, card border `#ecdfd5`, chip `#fde4d3`, background `#fff8f3` with peach radial glows. Cards 22px radius, main white panel 28px radius. Headings weight 500, tracking `-0.02em`. Orange only for hero highlight, number badges, final CTA button.
- **Structure:** create `app/(landing)/page.tsx` plus `components/landing/*` section components, with `lib/landing-content.ts` holding all copy, table rows, and FAQs. Remove the old `components/landing.tsx` once the new page composes correctly. Keep `app/landing.css` (light-only) for the new components.

## Page sections (in order)

1. **Nav (pill):** logo square + "Sampaloc Lake" · Background · Method · Limitations · Team · FAQs · Contact · black "Open dashboard" button.
2. **Hero:** eyebrow `BS Computer Engineering thesis · LSPU Santa Cruz`. H1 = full thesis title with `Dissolved Oxygen via Regression` in orange. Subtext and two buttons (Open dashboard, Read the background). Map in right column.
3. **Facts strip:** 4 small cards — Study site · Parameters · Platform (Patriarca et al., 2026 prototype) · Analysis (multiple linear regression).
4. **Photo banner:** existing image + credit.
5. **Background:** 3 cards — The lake · The risk (Jan 2021 fish kill; DO changes through the day) · The gap (earlier prototype only monitored).
6. **Objectives:** 4 numbered cards — Build · Test · Model · Evaluate.
7. **Parameters table:** Parameter · Unit · Sensor · Guideline. Note that ranges do not rate the whole lake. Scrolls inside its card on phones.
8. **How it works:** 4 cards — Sensors → Wi-Fi/Firebase → Dashboard → DO estimate. Below: Regression (held-back days, R², RMSE) and Validation (reference instruments, lab for DO and pH).
9. **Limitations:** one card, 5 bullets.
10. **Team:** 4 person cards + one line crediting Patriarca et al. (2026).
11. **FAQs:** collapsed `<details>/<summary>` with +/– toggle — 5 questions.
12. **Key references:** 5 items alphabetical — Cinco, DENR, Duka, Patriarca et al., Staehr. Small text.
13. **Contact:** campus, course, representative, email, Facebook. Then the `See how the lake is doing.` CTA card with orange Open dashboard button.
14. **Footer:** `LSPU Santa Cruz · Student thesis · Supplementary information only.`

## Behavior

- Mobile: no "Open dashboard" in the top bar; show name + hamburger opening a menu with Background, Method, Limitations, Team, FAQs, Contact. Close on link click, Escape, and outside click.
- Smooth anchor scroll with `scroll-padding-top` so headings clear the sticky nav.
- Parameters table wrapped in `overflow-x: auto`.
- Map lazy-loaded via `next/dynamic` `ssr: false`.
- Accessibility: visible focus, sufficient muted contrast, map `aria-label`, image alt text, keyboard-operable FAQ toggles.
- Light mode only: remove the `prefers-color-scheme` interpolation from `globals.css`.

## Resolved by the human partner

1. **Key references:** surname + "et al." is acceptable. Patriarca et al. (2026) is `IoT-Based Water Quality Monitoring in Sampaloc Lake, Laguna`, LSPU Santa Cruz Main Campus. Do not invent titles, years, or URLs for Cinco, Duka, or Staehr.
2. **Parameters table:** the repo's existing ranges are approved — DO 5.0–9.0 mg/L, temperature 25–32 °C, pH 6.5–8.5, turbidity 1–50 NTU, TDS 50–800 µS/cm. Keep the note that ranges do not rate the whole lake and do not present them as an official safety standard.
3. **Regression / Validation cards:** ignore metrics for now. Describe the method in one line each with no invented numbers.
4. **FAQs:** reuse the existing grounded answers from `components/landing.tsx`, adjusted to the "appears after upload, per-station last-monitoring time" decision.
5. **Font:** keep the self-hosted Outfit file (no `next/font/google`).
6. **Shared CSS tokens:** keep the `@property`/transition palette block in `globals.css` intact because the dashboard shares it. Ensure the landing page renders light-only without changing dashboard styling.

## Builder latitude

The following are the builder's call and need no further input: exact CSS implementation, component file names within `components/landing/`, exact markup for cards and grids, ordering of CSS rules, and how to split/retain `app/landing.css`. Any change to the section list, the copy, the named assets, the design tokens, or the open items above must go back to the human partner.
