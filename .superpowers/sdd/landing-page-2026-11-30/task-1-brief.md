# Task 1 brief

Source: docs/superpowers/plans/2026-11-30-landing-page.md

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
  assert.equal(hero.eyebrow, "BS Computer Engineering thesis Â· LSPU Santa Cruz");
  assert.equal(hero.highlight, "Dissolved Oxygen via Regression");
  assert.ok(hero.before.endsWith("Modeling of"));
  assert.ok(hero.after.startsWith("for Decision Support System"));
  assert.equal(hero.subtext, "A station-based monitoring website and a regression model for dissolved oxygen, built to support the San Pablo City LGU.");
});

test("photo keeps the required CC attribution", () => {
  assert.equal(photo.title, "Sampaloc Lake, San Pablo City.");
  assert.match(photo.credit.join(" Â· "), /Photo: Ralff Nestor Nacor Â· CC BY-SA 4\.0 Â· Cropped to fit\./);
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
Expected: FAIL â€” cannot find module `../lib/landing-content.ts`.

- [ ] **Step 3: Implement `lib/landing-content.ts`**

Export the constants above with exactly these values:

- `nav`: `brand: "Sampaloc Lake"`, links in order `Background (#background), Method (#method), Limitations (#limitations), Team (#team), FAQs (#faqs), Contact (#contact)`, `dashboard: "Open dashboard"`, `dashboardHref: "/dashboard"`.
- `hero`: the assertions in the test; `before` = `Development of an IoT-based Water Quality Monitoring System Using Multivariate Predictive Modeling of`; `after` = `for Decision Support System of Sampaloc Lake`; buttons `Open dashboard` and `Read the background` (`#background`).
- `facts` (4 `{ title, text }`): `Study site` / `Sampaloc Lake, San Pablo City`; `Parameters` / `Five water-quality sensors`; `Platform` / `Patriarca et al., 2026 prototype`; `Analysis` / `Multiple linear regression`.
- `photo`: `src`, `alt: "Sampaloc Lake, San Pablo City, seen from the shoreline"`, `title`, `credit: ["Photo: Ralff Nestor Nacor", "CC BY-SA 4.0", "Cropped to fit."]`, `photoHref` (existing Wikimedia file URL from `components/landing.tsx:79`), `licenseHref` (`https://creativecommons.org/licenses/by-sa/4.0/`).
- `background` (3 `{ title, text }`): `The lake` / `Sampaloc Lake in San Pablo City is the focus of this study.`; `The risk` / `A January 2021 fish kill and daily changes in dissolved oxygen show why conditions need watching.`; `The gap` / `An earlier prototype monitored conditions but did not estimate dissolved oxygen.`
- `objectives` (4 `{ title, text }`): `Build` / `A station-based monitoring website for the lake.`; `Test` / `The sensor readings and saved station visits.`; `Model` / `Dissolved oxygen from the other water-quality parameters.`; `Evaluate` / `The model against held-back observations.`
- `method`: `flow` (4 `{ title, text }`) â€” `Sensors` / `Five water-quality probes at the station.`; `Wi-Fi / Firebase` / `Readings are sent to Firebase for storage.`; `Dashboard` / `Saved readings and station history are shown here.`; `DO estimate` / `A regression model estimates dissolved oxygen.`; plus `regression: "Held-back days test the model using R-squared and RMSE."` and `validation: "Reference instruments and lab analysis check dissolved oxygen and pH readings."`
- `limitations`: five one-line strings â€” readings appear after upload, not live; one prototype visits fixed stations so visits are not simultaneous; reference ranges are provisional and do not rate the whole lake; dissolved oxygen is a model output, not a direct measurement; this is a student thesis, not an official monitoring service.
- `team`: four `{ name, photo }` in this order â€” `Jimenez, Kenizzite D.` / `kenizzite-jimenez`; `Reyes, Nathaniel E.` / `nathaniel-reyes`; `Santos, Kyron H.` / `kyron-santos`; `Silvestre, Jomari G.` / `jomari-silvestre`; plus `credit: "Based on Patriarca et al. (2026), IoT-Based Water Quality Monitoring in Sampaloc Lake, Laguna."`
- `faqs`: the five questions in the test, answers â€” `The dashboard shows the latest sensor values and a history of saved readings.`; `No. Readings appear after the device uploads them, and each station shows its own last-monitoring time.`; `It is a regression estimate of dissolved oxygen from temperature, pH, turbidity, and TDS, not a direct sensor reading.`; `You can browse saved readings on the History page and download an Excel file there.`; `No. It is a student thesis project, and the information is supplementary only.`
- `references`: five `{ label, note? }` in alphabetical order â€” `Cinco et al.`, `DENR DAO 2016-08`, `Duka et al.`, `Patriarca et al. (2026)` with the note from the test, `Staehr et al.`. Do not add titles, years, or URLs for the first, third, or fifth.
- `contact`: `campus: "LSPU Santa Cruz Main Campus"`, `course: "BS Computer Engineering"`, `representative`, `email`, `facebook` from the test.
- `footer: "LSPU Santa Cruz Â· Student thesis Â· Supplementary information only."`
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

