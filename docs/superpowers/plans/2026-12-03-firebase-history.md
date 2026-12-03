# Firebase History Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace local SQLite sensor history with an append-only history store in Firebase Realtime Database.

**Architecture:** A new async `FirebaseHistoryStore` mirrors the current `StationStore` surface. The collector writes snapshots and collector state to Firebase; API routes read paged snapshots from Firebase. GPS grouping logic is ported unchanged. No local disk, no snapshot cap, no delete endpoints.

**Tech Stack:** Next.js 16 route handlers, Node 24 `fetch`, Firebase RTDB REST API, `node:test` with a local fake REST surface.

**Spec:** `docs/superpowers/specs/2026-12-02-firebase-history-design.md`

## Global Constraints

- Device database URL stays `FIREBASE_DATABASE_URL`; history uses `HISTORY_FIREBASE_URL` and `HISTORY_FIREBASE_SECRET`.
- History URL: `https://sampaloclake-water-quality-dss-default-rtdb.asia-southeast1.firebasedatabase.app`.
- Secret is server-only; never in client bundles, Git, or README.
- Snapshot cadence 15 s; save only changed readings.
- Snapshots namespaced under `History/<device-host>/`.
- No `GPS_HISTORY_DIR`, no SQLite store, no 2000-snapshot prune.
- Export returns every matching snapshot via paging; never silently truncate.
- Delete UI and delete API are removed.

## Review Focus

- Secret must never reach the browser.
- Paging must include every matching snapshot when filters skip many keys.
- First new capture after migration must not be suppressed by stale `lastRecord`.
- Missing/invalid history config must produce a truthful error, not fake data.
- A second device hostname must not merge into the first device's history.

---

### Task 1: History Firebase config and REST client

**Files:**
- Modify: `lib/firebase-source.ts`
- Test: `tests/firebase-reading.test.ts`

**Interfaces:**
- Consumes: nothing
- Produces: `configuredHistoryFirebase(): URL | null`, `historyAuth(): string | null`, `firebaseRequest(endpoint: URL, secret: string, method?: string, body?: unknown): Promise<unknown>`

- [ ] **Step 1: Write failing tests** for URL validation (reject http, wrong host, path, port, credentials), auth being required, and `firebaseRequest` appending `?auth=` and parsing JSON.
- [ ] **Step 2: Run tests, verify they fail.**
- [ ] **Step 3: Implement the three exports in `lib/firebase-source.ts`.**
- [ ] **Step 4: Run tests, verify they pass.**
- [ ] **Step 5: Commit.**

### Task 2: Firebase-backed history store

**Files:**
- Create: `lib/firebase-history-store.ts`
- Test: `tests/firebase-history-store.test.ts`

**Interfaces:**
- Consumes: `firebaseRequest`, `parseFirebaseReading`, `parseFirebaseCoordinates`, types from `lib/station-history.ts`
- Produces: class `FirebaseHistoryStore` with `capture`, `overview`, `history`, `readingsForExport`; constructor `(endpoint: URL, secret: string, fetchImpl?: typeof fetch)`

- [ ] **Step 1: Write failing tests using a local fake REST** for: capture inserts a paged snapshot; changed-only rule; overview state after capture; GPS dwell grouping; paged history filtering; export yielding all snapshots; device host namespace in path.
- [ ] **Step 2: Run tests, verify they fail.**
- [ ] **Step 3: Implement the store, porting GPS logic from `lib/station-store.ts` unchanged.**
- [ ] **Step 4: Run tests, verify they pass.**
- [ ] **Step 5: Commit.**

### Task 3: Wire collector and API routes, remove SQLite and delete

**Files:**
- Modify: `lib/station-collector.ts`, `instrumentation.ts`, `app/api/history/route.ts`, `app/api/history/export/route.ts`, `components/station-history.tsx`, `app/dashboard.css` (delete-only styles), `tests/station-history.test.ts`, `.env.example`, `README.md`
- Delete: `lib/station-store.ts`

**Interfaces:**
- Consumes: `FirebaseHistoryStore`
- Produces: same public API responses minus delete

- [ ] **Step 1: Write failing tests** for config missing returning a truthful error and delete button removal.
- [ ] **Step 2: Run tests, verify they fail.**
- [ ] **Step 3: Replace `stationStore(endpoint)` with `new FirebaseHistoryStore(endpoint, secret)`; make route handlers async; remove DELETE route and Delete UI.**
- [ ] **Step 4: Run tests, typecheck, build; verify pass.**
- [ ] **Step 5: Commit.**

### Task 4: One-off migration script

**Files:**
- Create: `scripts/migrate-history.mjs`

**Interfaces:**
- Consumes: local SQLite file and `HISTORY_FIREBASE_URL` / `HISTORY_FIREBASE_SECRET`
- Produces: snapshots written to Firebase; existing keys skipped

- [ ] **Step 1: Write a checkable dry-run test** that lists the 19 local snapshots and the target keys without writing.
- [ ] **Step 2: Implement the script with `--dry-run` and live modes.**
- [ ] **Step 3: Run dry-run, verify counts.**
- [ ] **Step 4: Commit. Do not run live mode until the human sets the env vars.**
