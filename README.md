<div align="center">

![Sampaloc Lake, San Pablo City](public/images/sampaloc-lake.jpg)

# Sampaloc Lake Water Quality Monitoring

**Development of an IoT-based Water Quality Monitoring System Using Multivariate Predictive Modeling of Dissolved Oxygen via Regression for Decision Support System of Sampaloc Lake**

A public landing page and read-only dashboard for a BS Computer Engineering student research project at LSPU Santa Cruz. It pairs a solar-powered IoT buoy on Sampaloc Lake with a moving prototype monitoring website, an experimental 2-hour dissolved oxygen regression forecast, and an interactive 3D prototype viewer.

[Overview](#overview) · [Features](#features) · [Getting started](#getting-started) · [Configuration](#configuration) · [Data](#data) · [Firmware](#firmware) · [Team](#team)

</div>

[![Node.js](https://img.shields.io/badge/Node.js-%E2%89%A524-339933?logo=node.js&logoColor=white)](https://nodejs.org)
[![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=next.js&logoColor=white)](https://nextjs.org)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Three.js](https://img.shields.io/badge/Three.js-WebGL-000000?logo=threedotjs&logoColor=white)](https://threejs.org)
[![Tests](https://img.shields.io/badge/tests-81%20passing-339933)](https://nodejs.org/api/test.html)
[![Project type](https://img.shields.io/badge/project-student%20research-8A2BE2)](#overview)

## Table of contents

- [Overview](#overview)
- [Features](#features)
- [Tech stack](#tech-stack)
- [Getting started](#getting-started)
- [Configuration](#configuration)
- [Data](#data)
  - [Firebase data contract](#firebase-data-contract)
  - [Sensor history](#sensor-history)
  - [3D station map](#3d-station-map)
- [Firmware](#firmware)
- [Project structure](#project-structure)
- [Verification](#verification)
- [Team](#team)
- [Acknowledgments and attribution](#acknowledgments-and-attribution)

## Overview

Sampaloc Lake in San Pablo City experienced a fish kill in January 2021, and dissolved oxygen changes daily. Building on the floating IoT monitoring buoy developed by Palconan, Patriarca, & Uy (2026), this project tracks five water-quality parameters in near-real time and forecasts dissolved oxygen two hours ahead using Ridge multiple linear regression. The website is a decision-support aid for the San Pablo City LGU — it is supplementary information from a student research project, not an official monitoring service.

The app has a public landing page and five read-only dashboard views. Sensor ingestion happens outside the browser's write permissions via a server-side collector (triggered every 15 seconds by a Cloudflare Cron Worker on Vercel, or by an in-process timer in local development).

## Features

- **Landing page (`/`)** — study background, objectives, method, parameter reference ranges, live-polling sensor rail, Sampaloc Lake map, team, FAQs, contact, and institutional footer.
- **Overview (`/dashboard`)** — latest stored readings with provisional range badges (`Below Normal` / `Normal` / `Above Normal`), collector status, experimental 2-hour DO forecast box, recent DO captures rail, and a 3D lake map.
- **History (`/dashboard/history`)** — date (`Today`, `Pick date`, `Pick month`, `All dates`), station (when GPS tracking is enabled), and parameter filters, an on-page **Period Summary** strip (Average, Min, Max, and status per parameter), an interactive range-shaded chart, paginated log, and **Download Excel** (2-sheet `.xlsx` with `Summary` + `Sensor snapshots` named after the selected month or date).
- **DO prediction (`/dashboard/prediction`)** — experimental multi-horizon (`30 min`, `1 hr`, `2 hr`, `3 hr`) Ridge regression DO forecast compared against a persistence baseline, paired with a DO threshold decision-support guide.
- **Regression (`/dashboard/regression`)** — horizon-selectable (`30 min`–`3 hr`) interactive ±2σ DO response trend chart, animated standardized Ridge regression coefficients, leave-one-day-out (LODO) comparison metrics, and model metadata.
- **3D Prototype (`/dashboard/prototype`)** — interactive Three.js WebGL model of the floating buoy with openable hinged solar lid, live-reading 20×4 LCD texture, exploded view, toggleable lake water, clickable component inspector, and hardware pin / CHEMPRO lab accuracy table.
- **Live or offline data** — previews a bundled Firebase export by default; enable live reads with environment variables.
- **Automatic sensor history** — polls Firebase every 15 seconds and appends changed snapshots to Turso cloud SQLite (or the Firebase history fallback), even with no browser open.
- **Optional GPS stations** — groups captures into stations by GPS dwell time and distance when enabled.

## Tech stack

| Layer | Technology |
|---|---|
| Framework | Next.js 16 (App Router) |
| UI | React 19, TypeScript 5.9, native CSS design tokens |
| Charts, maps & 3D | Custom SVG/canvas charts, MapLibre GL JS + OpenFreeMap, Three.js (WebGL) |
| Storage | Turso cloud SQLite (`@libsql/client`, recommended for long-term LGU storage) or Firebase Realtime Database fallback |
| Export | `exceljs` |
| ML training | Python (`ml/`) → versioned JSON artifacts (`lib/models/`) |
| Tests | `node:test` with TypeScript stripping |

## Getting started

Use **Node.js 24 or newer**. In PowerShell:

```powershell
npm.cmd install
npm.cmd run dev
```

Open [localhost:3000](http://localhost:3000). Stop the server with `Ctrl+C` in its terminal.

| Page | Route |
|---|---|
| Landing | `/` |
| Overview | `/dashboard` |
| History | `/dashboard/history` |
| DO prediction | `/dashboard/prediction` |
| Regression | `/dashboard/regression` |
| 3D Prototype | `/dashboard/prototype` |

## Configuration

Copy `.env.example` to `.env.local` and restart the server after changing any of these:

| Variable | Purpose |
|---|---|
| `FIREBASE_DATABASE_URL` | Realtime Database origin. Leave blank to preview the bundled export. Supplied device: `https://arduinoproject-7c8cf-default-rtdb.firebaseio.com` (read access to `/LSPU_WATER_QUALITY/Data` required). |
| `TURSO_DATABASE_URL` | Recommended long-term history DB (`libsql://...` from Turso Free 5 GB tier). When set, history snapshots and permanent daily rollups are written to Turso instead of Firebase #2. |
| `TURSO_AUTH_TOKEN` | Auth token for your Turso database (server-only; never expose to the browser). |
| `COLLECTOR_SECRET` | Shared Bearer secret protecting `POST /api/collect` when running on Vercel + Cloudflare Cron (`workers/collector-cron.js`). |
| `HISTORY_FIREBASE_URL` | Legacy / fallback Realtime Database origin for sensor history when `TURSO_DATABASE_URL` is unset. |
| `HISTORY_FIREBASE_SECRET` | Database secret for the Firebase history fallback. Server-only; never expose it to the browser or commit it. |
| `GPS_STATION_TRACKING` | Set to `1` to collect coordinate changes and show station fields/filters. Disabled by default. |

Keep firmware credentials out of the web configuration.

## Data

### Firebase data contract

The dashboard previews the included Firebase export by default. With `FIREBASE_DATABASE_URL` set, the app refreshes the read-only `/LSPU_WATER_QUALITY/Data` record every 15 seconds.

Firebase overwrites one record. `SystemStatus` is the probe cycle stage. `An_Val0`, `An_Val1`, and `An_Val3` hold pH, dissolved oxygen (mg/L), and turbidity (NTU) respectively; `An_Raw2` holds the raw TDS probe reading calibrated to electrical conductivity (µS/cm) in `lib/firebase-reading.ts`; `DS18_TempC` holds temperature (°C).

Reference ranges shown in the UI are provisional inputs, not an official safety standard:

| Parameter | Unit | Normal range |
|---|---|---|
| Dissolved oxygen | mg/L | 5.0–9.0 |
| Temperature | °C | 25–32 |
| pH | — | 6.5–8.5 |
| Turbidity | NTU | 1–50 |
| TDS (EC) | µS/cm | 50–800 |

### Sensor history

**Download Excel** on History exports a 2-sheet `.xlsx` workbook (`Summary` + `Sensor snapshots`, named after the selected month or date) covering all snapshots matching the active date and station filter across every page, with Philippine Time (PHT) timestamps, measurement units, and blank cells for unavailable readings. Overview shows recent dissolved-oxygen captures in a scrolling row; History shows ten snapshots per page, an on-page **Period Summary** strip, and graphs the selected parameter with normal-range shading.

In production on Vercel, a Cloudflare Cron Worker (`workers/collector-cron.js`) runs every minute and calls `POST /api/collect` four times spaced 15 seconds apart (authenticated with `Bearer COLLECTOR_SECRET`). Changed buoy readings are written to **Turso cloud SQLite** (`snapshots` table for raw captures plus permanent `daily_rollups` for long-term LGU reporting). If `TURSO_DATABASE_URL` is not set, the app falls back to Firebase Realtime Database under `/LSPU_WATER_QUALITY/History/<device-host>/`. In local development (`npm.cmd run dev`), `instrumentation.ts` runs the same 15-second collector automatically. With GPS tracking enabled, grouping uses a 30 m radius and two minutes of continuous observations; coordinates unchanged for five minutes are flagged as unverified.

### 3D station map

Overview shows a reference map of Sampaloc Lake using OpenFreeMap and MapLibre GL JS (no API key required). With GPS tracking enabled, select **Device GPS** or a recorded station to plot its coordinates; the test point at `/dashboard?map=test` is display only. An OpenStreetMap link is available as a fallback when WebGL cannot load.

## Firmware

- Arduino Nano: `firmware/nano/nano.ino`
- ESP32: `firmware/ESP/ESP.ino` — uses OneWire, DallasTemperature, NeoGPS, LiquidCrystal I2C, WiFiManager, and the Firebase Arduino Client Library for ESP8266 and ESP32.

Copy `firmware/ESP/secrets.example.h` to `firmware/ESP/secrets.h` (ignored by Git), set a Wi-Fi setup portal password, and enter the current device Firebase token. On a 4 MB ESP32 Dev Module, select **Tools → Partition Scheme → Minimal SPIFFS (1.9MB APP with OTA/128KB SPIFFS)**; the sketch needs about 1.37 MB of program storage with ESP32 Arduino core 3.3.11.

The ESP32 reads `/LSPU_WATER_QUALITY/Settings` and updates `/LSPU_WATER_QUALITY/Data`. A cleaned single-device export is in `firmware/firebase-export.json`.

## Project structure

```text
app/                  Next.js App Router pages, layouts, favicon, and CSS
  (landing)/           Public landing page
  dashboard/           Overview, history, prediction, regression, prototype routes
  api/                 Firebase reading, collect, history/export, and prediction endpoints
components/            Dashboard views, 3D prototype viewer, charts, map, rails, status
  landing/             Landing-page sections
lib/                   Firebase adapters, Turso/Firebase history store, forecasting, prototype specs, units
  models/              Versioned DO forecast model artifacts (JSON)
ml/                    Offline Python training scripts for the DO forecast model
scripts/               History maintenance, Turso migration, model training, and scoring scripts
workers/               Cloudflare Cron Worker (`collector-cron.js`) for 15-second Vercel polling
firmware/              Arduino Nano and ESP32 sketches
instrumentation.ts     Starts the local 15-second collector on boot (skipped on Vercel)
public/images/         Lake photo and team portraits (see ATTRIBUTION.txt)
tests/                 node:test suites
```

## Verification

```powershell
npm.cmd test
npm.cmd run typecheck
npm.cmd run build
```

Maintenance & ML scripts:

```powershell
npm.cmd run score          # Score logged 2-hour DO forecasts against recorded actuals
npm.cmd run train:models   # Retrain 30m/1h/2h/3h DO Ridge models into lib/models/do-models-v1.json
npm.cmd run migrate:turso  # Migrate legacy Firebase #2 history into Turso cloud SQLite
npm.cmd run clear:history  # Clear snapshots and daily rollups in Turso (or Firebase #2 fallback)
```

## Team

Student researchers, LSPU Santa Cruz — BS Computer Engineering:

- Jimenez, Kenizzite D.
- Reyes, Nathaniel E.
- Santos, Kyron H.
- Silvestre, Jomari G.

## Acknowledgments and attribution

- Hardware prototype & CHEMPRO laboratory sensor validation: *IoT-Based Water Quality Monitoring in Sampaloc Lake, Laguna* by Palconan, Patriarca, & Uy (LSPU Santa Cruz, May 2026).
- Lake photograph: *Panorama of Sampalok Lake, San Pablo City* by [Ralff Nestor Nacor](https://commons.wikimedia.org/wiki/File:Panorama_of_Sampalok_Lake,_San_Pablo_City,_Laguna.jpg), [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The original is stored unchanged in `public/images/`; see [ATTRIBUTION.txt](public/images/ATTRIBUTION.txt).
- Map tiles by [OpenFreeMap](https://openfreemap.org/) via [MapLibre GL JS](https://maplibre.org/).
- README structure follows [matiassingers/awesome-readme](https://github.com/matiassingers/awesome-readme).

No license file has been added to this repository yet; contact the team for reuse terms.
