# Sampaloc Lake Water Quality DSS — handover

For a groupmate cloning this repo. Read this first, then `README.md` for feature detail and `PLAN.md` for the original planning record.

## What this project is

A Next.js website for a BS Computer Engineering thesis: a public landing page plus a read-only dashboard that shows IoT water-quality readings from Sampaloc Lake, an experimental two-hour dissolved-oxygen forecast, and (eventually) a regression estimate of dissolved oxygen.

Current live site: https://sampaloc-lake-water-quality-dss-production.up.railway.app

The `.tech` domain uses a free Namecheap 301 redirect to that URL; it is not configured as a Railway custom domain.

## Repo and branches

- GitHub: https://github.com/zenitchiii/sampaloc-lake-water-quality-dss
- Only branch: `main`. Feature branches were merged and deleted.
- No open pull requests were left behind.

## How the data flows now

```text
ESP32 sensors
  → Firebase #1: arduinoproject-7c8cf-default-rtdb.firebaseio.com
      /LSPU_WATER_QUALITY/Data        (one overwritten record, public read)
      /LSPU_WATER_QUALITY/Settings    (calibration, read by device)

Railway server (single long-running process)
  → reads Firebase #1 /Data every 15 s
  → saves changed snapshots to Firebase #2

Firebase #2: sampaloclake-water-quality-dss-default-rtdb.asia-southeast1.firebasedatabase.app
  /LSPU_WATER_QUALITY/History/arduinoproject-7c8cf-default-rtdb-firebaseio-com/
      snapshots/<19-digit id>   (append-only, no cap)
      meta                      (lastPollAt, lastRecord, lastReadingId, GPS state)
      forecast_log/<5-min key>  (DO forecasts, written server-side Dec 15–17 only)

Browser
  → Railway API only:
      /api/firebase/reading  → Firebase #1 (latest live value)
      /api/history           → Firebase #2 (overview, recent, pages)
      /api/history/export    → Firebase #2 → Excel workbook
      /api/prediction        → Firebase #2 (last 35 min) → 2 h DO forecast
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
| DO forecast (experimental) | `/dashboard/prediction` |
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

## DO forecast (experimental)

- `lib/models/do-model-v1.json` is a ridge-regression artifact, version `do-2h-v1.1-feb2026`. It predicts the change in DO two hours ahead from the smoothed DO baseline, then adds that baseline back. Inputs are one-minute bucket means from the last ~20 minutes: DO, pH, temperature, turbidity, TDS, hour of day (Asia/Manila), and 15-minute changes in DO and temperature.
- The collector saves **only changed readings**, so a missing minute means "unchanged", not "no data". `lib/do-forecast.ts` forward-fills missing minutes for up to 10 minutes; `FFILL` there and `FFILL_MIN` in `ml/features.py` must stay equal (10).
- Trained on six days (2026-02-13…20). Valid only for inputs from **9:00 AM to 2:00 PM Manila time**; outside that window `/api/prediction` returns `ok: false` with a reason. It only barely beats persistence in leave-one-day-out validation, is **not validated**, and must never be shown as an accurate measurement. The UI labels it "experimental" and shows the persistence value next to the forecast.
- `/api/prediction` does one bounded read of the last **35 minutes** via `FirebaseHistoryStore.recentReadings()` plus the `meta` read for `lastPollAt`; freshness comes from the poll time, not the newest snapshot. The secret stays server-side. The dashboard Home box and `/dashboard/prediction` both poll it every 60 seconds.
- From **December 15–17, 2026 (Manila time)** only, each valid forecast is written to `forecast_log` under the same device namespace. Logging stops at **13:55**, not 14:00, so every logged forecast can be verified by 16:00. The key is a five-minute bucket, and `logForecastIfAbsent` keeps the first entry written per five-minute bucket without overwriting it on repeated polls. No second collector process is started.
- To score after the logging window, export the three Firebase env vars in your shell (plain Node does not load Next's `.env`) and run `npm run score`. Because history is changed-only, the actual DO is the **last snapshot at or before the target time**, accepted only if the next snapshot exists within 10 minutes; otherwise the forecast is reported as "unscored (data gap)". The script prints scored/unscored counts per day, per-day and pooled RMSE, MAE and R² for both the model and the logged persistence value, and the share of scored forecasts where the model's absolute error was smaller. Use leave-one-day-out reasoning; never random row splits.
- To swap in a later model, change the single import in `lib/do-forecast.ts` to the new JSON path; the version string comes from the artifact. The `ml/` scripts (`data.py`, `features.py`, `train.py`, `README.md`) are offline training only — see Retraining below.

### Retraining

Run this **once, before Dec 15**, with the Dec 15–17 days held out as the test set — do not use them to choose or train v2:

```text
python ml/train.py --files <feb-workbook.xlsx> <dec-export.xlsx> --through 2026-12-14 --version do-2h-v2 --out lib/models/do-model-v2.json
```

Then change the single import in `lib/do-forecast.ts` to the v2 JSON. After scoring the three test days, retrain the final model with `--through 2026-12-17 --version do-2h-v3` (same files and output pattern, with `v2` replaced by `v3`). `ml/README.md` has the same commands.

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
9. An experimental two-hour DO forecast was added: a versioned model artifact, a server-side prediction API, experimental UI on the dashboard, five-minute-bucket forecast logging, and an offline scoring script.
10. The model was retrained as `do-2h-v1.1-feb2026` with 10-minute forward-fill for changed-only history; freshness now comes from `meta.lastPollAt`, logging stops at 13:55, and scoring uses the last snapshot before the target with a 10-minute gap limit. The old `ml/` training scripts were replaced by `data.py`, `features.py`, `train.py` and `README.md`.

## Still outstanding

- **Regression is still a placeholder** (`UnavailableView`). The DO forecast page now works, but the model is unvalidated and only marginally beats persistence — treat both numbers as experimental.
- The 31 old local test snapshots were deleted; only snapshots collected since deployment exist.
- The old `arduinoproject-7c8cf` database root is publicly readable and contains other projects' nodes, some with credential-like fields. If you control it, tighten its rules.

## Team

Jimenez, Kenizzite D.; Reyes, Nathaniel E.; Santos, Kyron H.; Silvestre, Jomari G. — LSPU Santa Cruz, BS Computer Engineering.

Lake photo credit and license are in `public/images/ATTRIBUTION.txt`.
