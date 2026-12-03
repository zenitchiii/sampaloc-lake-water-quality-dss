# Sampaloc Lake Water Quality DSS — handover

For a groupmate cloning this repo. Read this first, then `README.md` for feature detail and `PLAN.md` for the original planning record.

## What this project is

A Next.js website for a BS Computer Engineering thesis: a public landing page plus a read-only dashboard that shows IoT water-quality readings from Sampaloc Lake and (eventually) a regression estimate of dissolved oxygen.

Current live site: https://sampaloc-lake-water-quality-dss-production.up.railway.app

The `.tech` domain uses a free Namecheap 301 redirect to that URL; it is not configured as a Railway custom domain.

## Repo and branches

- GitHub: https://github.com/zenitchiii/sampaloc-lake-water-quality-dss
- Only branch: `main`. Feature branches were merged and deleted.
- No open pull requests were left behind.

## How the data flows now

```text
ESP32 sensors
  → Firebase #1: ardinoproject-7c8cf-default-rtdb.firebaseio.com
      /LSPU_WATER_QUALITY/Data        (one overwritten record, public read)
      /LSPU_WATER_QUALITY/Settings    (calibration, read by device)

Railway server (single long-running process)
  → reads Firebase #1 /Data every 15 s
  → saves changed snapshots to Firebase #2

Firebase #2: sampaloclake-water-quality-dss-default-rtdb.asia-southeast1.firebasedatabase.app
  /LSPU_WATER_QUALITY/History/arduinoproject-7c8cf-default-rtdb-firebaseio-com/
      snapshots/<19-digit id>   (append-only, no cap)
      meta                      (lastPollAt, lastRecord, lastReadingId, GPS state)

Browser
  → Railway API only:
      /api/firebase/reading  → Firebase #1 (latest live value)
      /api/history           → Firebase #2 (overview, recent, pages)
      /api/history/export    → Firebase #2 → Excel workbook
```

The browser never talks to Firebase directly. The database secret stays server-side.

### Why there are two Firebase databases

- The **old database** belongs to the device. The ESP32 only overwrites one small record; it has no timestamps or station IDs.
- The **new database** is the permanent history. The server supplies the timestamp by saving a snapshot whenever a value changes.

### Important rules

- **Only one process should run the collector.** Running a second copy (e.g. on Vercel) can write duplicate snapshot IDs.
- Vercel's old deployment still exists but is **stale and unused**. It runs the pre-Firebase SQLite code and fails history with `ENOENT /var/task/.data`. Ignore it.
- The history database secret grants full admin to that database. Never commit it or put it in a browser bundle.

## Local setup

Requires **Node.js 24 or newer**.

```powershell
git clone https://github.com/zenitchiii/sampaloc-lake-water-quality-dss.git
cd sampaloc-lake-water-quality-dss
npm install
copy .env.example .env
```

Fill in `.env`:

```dotenv
FIREBASE_DATABASE_URL=https://arduinoproject-7c8cf-default-rtdb.firebaseio.com
HISTORY_FIREBASE_URL=https://sampaloclake-water-quality-dss-default-rtdb.asia-southeast1.firebasedatabase.app
HISTORY_FIREBASE_SECRET=<database secret from Firebase console>
# GPS_STATION_TRACKING=1   # optional
```

Get the secret from Firebase console → Project settings → Service accounts → **Database secrets** for the `sampaloclake-water-quality-dss` project. Firebase shows a legacy-token deprecation warning, but the REST `?auth=` call still works.

Run and verify:

```powershell
npm run dev
npm test
npm run typecheck
npm run build
```

Open http://localhost:3000.

## Routes

| Page | Route |
|---|---|
| Landing | `/` |
| Home | `/dashboard` |
| History | `/dashboard/history` |
| DO prediction | `/dashboard/prediction` |
| Regression | `/dashboard/regression` |

## Firebase field mapping

The device record contains:

| Field | Meaning |
|---|---|
| `An_Val0` | pH |
| `An_Val1` | dissolved oxygen (mg/L) |
| `An_Raw2` | raw TDS probe reading; firmware reports electrical conductivity |
| `An_Val3` | turbidity (NTU) |
| `DS18_TempC` | temperature (°C) |
| `SystemStatus` | current probe cycle stage |
| `GPS_Lat_Cur`, `GPS_Lon_Cur` | GPS coordinates; `0.000000000` means unavailable |

The TDS probe output is calibrated from `An_Raw2` to µS/cm in `lib/firebase-reading.ts`. When `An_Raw2` is `0`, TDS shows as `Unavailable`.

Reference ranges shown in the UI: DO 5.0–9.0 mg/L, temperature 25–32 °C, pH 6.5–8.5, turbidity 1–50 NTU, TDS 50–800 µS/cm. They are provisional, not a safety standard.

## Sensor history

- The collector saves only changed readings, so a steady sensor produces few snapshots.
- History shows ten snapshots per page with station/parameter filters when GPS tracking is enabled.
- **Download Excel** exports every matching snapshot, not just the visible page.
- There is no Delete button and no snapshot cap. To clear history, use `scripts/clear-history.mjs` with the env vars set (it needs the secret).
- `scripts/migrate-history.mjs` was used to upload older local SQLite snapshots. Those local test snapshots have been deleted, so the script is no longer needed.

## Deployment

Railway Free plan runs `npm run build` then `npm run start`. `package.json` pins Node ≥24 and binds `next start` to `0.0.0.0`.

Set these in the Railway service's Variables tab:

```text
FIREBASE_DATABASE_URL=https://arduinoproject-7c8cf-default-rtdb.firebaseio.com
HISTORY_FIREBASE_URL=https://sampaloclake-water-quality-dss-default-rtdb.asia-southeast1.firebasedatabase.app
HISTORY_FIREBASE_SECRET=<same secret>
GPS_STATION_TRACKING=1   # optional
```

Railway rebuilds automatically on a push to `main`.

## What changed along the way (so the history makes sense)

1. The README was rewritten into a structured, awesome-readme-style document.
2. The simulated/demo dashboard and all its mock playback code were removed.
3. All feature branches were merged into `main` and deleted.
4. Local SQLite history was tried on Vercel and failed because the serverless filesystem is read-only (`ENOENT: mkdir /var/task/.data`).
5. History was moved to Firebase Realtime Database:
   - new async store in `lib/firebase-history-store.ts`;
   - API routes and collector updated;
   - Delete UI/routes removed;
   - the 2000-snapshot cap removed.
6. Two query bugs were found and fixed on deploy:
   - Firebase needs `orderBy="$key"` with quotes;
   - a Firebase key cannot contain dots, so the device hostname is sanitized (`arduinoproject-7c8cf-default-rtdb-firebaseio-com`).
7. A compact "Open dashboard" button was added to the mobile landing header.
8. A free Namecheap 301 redirect points the `.tech` domain at the Railway URL. Vercel is no longer used.

## Still outstanding

- **DO prediction and Regression pages are placeholders** (`UnavailableView`). They need a fitted model artifact with coefficients, intercept, R²/RMSE and an agreed prediction target before they can show real results.
- The 31 old local test snapshots were deleted; only snapshots collected since deployment exist.
- The old `arduinoproject-7c8cf` database root is publicly readable and contains other projects' nodes, some with credential-like fields. If you control it, tighten its rules.

## Team

Jimenez, Kenizzite D.; Reyes, Nathaniel E.; Santos, Kyron H.; Silvestre, Jomari G. — LSPU Santa Cruz, BS Computer Engineering.

Lake photo credit and license are in `public/images/ATTRIBUTION.txt`.
