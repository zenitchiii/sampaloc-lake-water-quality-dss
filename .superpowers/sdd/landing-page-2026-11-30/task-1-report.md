# Task 1 report — Copy data file

Status: DONE_WITH_CONCERNS

## What I implemented

- Created `lib/landing-content.ts`: a plain-data module exporting all 14 required constants — `nav`, `hero`, `facts`, `photo`, `background`, `objectives`, `method`, `limitations`, `team`, `faqs`, `references`, `contact`, `footer`, `headings`. No dependencies, no logic, no firmware or dashboard changes.
- Created `tests/landing-content.test.ts` with the six tests from the brief (hero title, CC attribution, FAQs + banned copy, references, no fabricated metrics, contact details).
- All copy matches the brief/plan values, including the existing Wikimedia `photoHref`, the three-part CC credit, grounded FAQ answers, alphabetical references with no invented bibliographic details, and no placeholder copy.
- Followed TDD: RED → GREEN → full suite → typecheck → commit.

## Test results

- Baseline before work: `npm test` → 21 tests, 21 pass, 0 fail.
- Final `npm test` → **27 tests, 27 pass, 0 fail** (21 pre-existing + 6 new). Only the pre-existing Node SQLite `ExperimentalWarning` appears; no failures, errors, or skipped tests.
- `npm run typecheck` (`tsc --noEmit`) → clean, no output.
- `npm test` run once more before commit with pristine output (same 27/27 result).

## TDD evidence

### RED — command: `npm test` (after adding the test, before the module)

Key output (exit code 1; `ℹ tests 21 / ℹ pass 21 / ℹ fail 1`):

```text
node:internal/modules/esm/resolve:274
    throw new ERR_MODULE_NOT_FOUND(
          ^
Error [ERR_MODULE_NOT_FOUND]: Cannot find module 'C:\Users\Admin\Downloads\My Projects\sampaloc-lake-water-quality-dss\lib\landing-content.ts' imported from C:\Users\Admin\Downloads\My Projects\sampaloc-lake-water-quality-dss\tests\landing-content.test.ts
    at finalizeResolution (node:internal/modules/esm/resolve:274:11)
    ...
✖ tests\landing-content.test.ts (174.2084ms)
✖ failing tests:
test at tests\landing-content.test.ts:1:1
✖ tests\landing-content.test.ts (174.2084ms)
  'test failed'
```

Expected: the module does not exist yet, so the import fails and exactly the new test file fails while all 21 pre-existing tests pass.

### GREEN — command: `npm test` (after creating the module)

```text
✔ hero uses the full thesis title with the highlighted clause (1.8518ms)
✔ photo keeps the required CC attribution (0.496ms)
✔ exactly five FAQs with grounded answers and no placeholder copy (1.4592ms)
✔ references are alphabetical and do not invent bibliographic details (0.2914ms)
✔ method cards carry no fabricated metrics (0.3766ms)
✔ contact details match the approved plan (0.2234ms)
ℹ tests 27
ℹ suites 0
ℹ pass 27
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
```

Expected: all six new assertions pass and all 21 pre-existing tests remain green.

## Files changed

- `lib/landing-content.ts` (new, 152 lines)
- `tests/landing-content.test.ts` (new, 58 lines)
- Commit: `69c329c feat: add landing page copy data` (2 files, 187 insertions)

No other files were committed. Pre-existing working-tree changes (`next-env.d.ts` modified; untracked `.superpowers/` and `docs/`) were left untouched.

## Self-review findings

- Completeness: every required export exists; every value from the brief's Step 3 is present. The ten banned placeholder strings are absent from the module (asserted for FAQ answers, `method` values, and `limitations`).
- Quality/YAGNI: plain data only; no types, helpers, wrappers, or configuration beyond what the constants require. No new dependencies. Existing repo conventions followed (`.ts` imports with extension, `node:test`/`node:assert`).
- Tests verify real behavior: exact-string assertions plus structural checks (five FAQs, reference ordering, no digits in method text, banned copy scan) rather than tautologies.
- Typecheck clean; no firmware, dashboard, CSS, or Next.js API touched, so the Next.js docs note in `AGENTS.md` was not relevant here.

## Concerns

1. **Encoding discrepancy (resolved by judgment, please confirm):** the brief file literally contains double-encoded `Â·` (bytes `C3 82 C2 B7`) in the eyebrow, photo credit join/regex, and footer. Its cited source plan (`docs/superpowers/plans/2026-11-30-landing-page.md`), the spec, and the existing `components/landing.tsx` all use a proper middle dot `·` (bytes `C2 B7`). I used the proper `·` in both test and data so the page renders correct copy. If the controller wants the brief's bytes verbatim, change those three spots to `Â·` in both files (tests would still pass).
2. **Shapes not specified by the brief:** because later tasks consume these constants, I chose `hero.buttons: { label, href }[]`, `nav.links: { label, href }[]`, and `team.people: { name, photo }[]` with `team.credit` alongside. The brief only fixed the values/order for these, not the field names, so Tasks 2–4 must use these names.
3. **Limitation wording:** the brief describes the five bullets semantically rather than verbatim; I wrote one-line sentences that match those descriptions and the spec's "appears after upload / not live / provisional ranges / model output / student thesis" decisions. No metrics or claims were invented.
