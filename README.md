<div align="center">

![Sampaloc Lake, San Pablo City](public/images/sampaloc-lake.jpg)

# Sampaloc Lake Water Quality DSS

**Development of an IoT-based Water Quality Monitoring System Using Multivariate Predictive Modeling of Dissolved Oxygen via Regression for Decision Support System of Sampaloc Lake**

A public landing page and read-only dashboard for a BS Computer Engineering thesis at LSPU Santa Cruz. It pairs an IoT sensor prototype on Sampaloc Lake with a station-based monitoring website and a regression estimate of dissolved oxygen.

[Overview](#overview) · [Features](#features) · [Getting started](#getting-started) · [Configuration](#configuration) · [Data](#data) · [Firmware](#firmware) · [Limitations](#limitations-and-open-decisions) · [Team](#team)

</div>

[![Node.js](https://img.shields.io/badge/Node.js-%E2%89%A524-339933?logo=node.js&logoColor=white)](https://nodejs.org)
[![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=next.js&logoColor=white)](https://nextjs.org)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Tests](https://img.shields.io/badge/tests-node%3Atest-6A737D)](https://nodejs.org/api/test.html)
[![Project type](https://img.shields.io/badge/project-student%20thesis-8A2BE2)](#overview)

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
  - [Demo mode](#demo-mode)
- [Firmware](#firmware)
- [Project structure](#project-structure)
- [Verification](#verification)
- [Limitations and open decisions](#limitations-and-open-decisions)
- [Team](#team)
- [Acknowledgments and attribution](#acknowledgments-and-attribution)

## Overview

Sampaloc Lake in San Pablo City experienced a fish kill in January 2021, and dissolved oxygen changes daily. This project monitors five water-quality parameters and estimates dissolved oxygen from the other readings using multiple linear regression. The website is a decision-support aid for the San Pablo City LGU — it is supplementary information from a student thesis, not an official monitoring service.

The app has a public landing page and four read-only dashboard views. Sensor ingestion happens outside the website's write permissions. The landing page includes a credited lake photograph, an intended-system flow diagram, and the four student researchers.

## Features

- **Landing page** — study background, method, parameter reference ranges, team, FAQs, and contact, with responsive navigation.
- **Home dashboard** — latest readings for the selected station, station summaries, sparklines, a predicted-DO summary, recent captures, and a 3D lake map.
- **History** — station/parameter/date filters, a timestamped inspectable chart with normal bands, paginated log, and **Download Excel** for all snapshots matching the filter.
- **DO prediction** — operational estimate with explicit inputs, target, and input/error context.
- **Regression** — model expression, coefficients, R²/RMSE, and correlations, with expandable technical detail.
- **Live or offline data** — previews a bundled Firebase export by default; enable live reads with one environment variable.
- **Automatic sensor history** — the Node server records Firebase changes to SQLite about every 15 seconds, even with no browser open.
- **Optional GPS stations** — group captures into stations by GPS dwell time and distance when enabled.
- **3D station map** — OpenFreeMap + MapLibre GL JS, tilted with 3D buildings where the basemap has them; no API key needed.
- **Demo mode** — the original simulated station dashboard with playback, charts, date filters, and illustrative model panels.
- **Thoughtful interface** — light/dark mode follows the system preference, ViewTransition crossfades where supported, auto-scrolling rails pause on hover/focus, and reduced-motion preferences disable reveal/theme animations.

## Tech stack

| Layer | Technology |
|---|---|
| Framework | Next.js 16 (App Router) |
| UI | React 19, TypeScript 5.9, native CSS design tokens |
| Charts and maps | Custom SVG/canvas charts, MapLibre GL JS, OpenFreeMap |
| Storage | Firebase Realtime Database (read-only), SQLite for local history |
| Export | exceljs |
| Tests | `node:test` with TypeScript stripping |

## Getting started

Use **Node.js 24 or newer**. In PowerShell:

```powershell
npm.cmd install
npm.cmd run dev
```

Open [localhost:3000](http://localhost:3000). Stop the server with Ctrl+C in its terminal.

| Page | Route |
|---|---|
| Landing | `/` |
| Home | `/dashboard` |
| History | `/dashboard/history` |
| DO prediction | `/dashboard/prediction` |
| Regression | `/dashboard/regression` |

## Configuration

Copy `.env.example` to `.env.local` and restart the server after changing any of these:

| Variable | Purpose |
|---|---|
| `FIREBASE_DATABASE_URL` | Realtime Database origin. Leave blank to preview the bundled export. Supplied device: `https://arduinoproject-7c8cf-default-rtdb.firebaseio.com` (read access to `/LSPU_WATER_QUALITY/Data` required). |
| `GPS_STATION_TRACKING` | Set to `1` to collect coordinate changes and show station fields/filters. Disabled by default. |
| `GPS_HISTORY_DIR` | Writable directory for the SQLite history. Defaults to the ignored `.data` directory; set a persistent path when hosting. |
| `DASHBOARD_DATA_SOURCE` | Set to `demo` for the original simulated station dashboard. |

Keep firmware credentials out of the web configuration.

## Data

### Firebase data contract

The dashboard previews the included Firebase export by default. With `FIREBASE_DATABASE_URL` set, the app refreshes the read-only `/LSPU_WATER_QUALITY/Data` record about every 15 seconds.

Firebase overwrites one record and includes no measurement timestamps or station IDs. `SystemStatus` is the probe cycle stage. `An_Val0`–`An_Val3` hold pH, dissolved oxygen, the TDS probe reading, and turbidity respectively. The paper's calibration procedure defines the TDS probe's firmware output in electrical conductivity (µS/cm) and turbidity in NTU; the paper computes TDS in ppm separately during analysis.

Reference ranges shown in the UI are provisional inputs, not an official safety standard:

| Parameter | Unit | Normal range |
|---|---|---|
| Dissolved oxygen | mg/L | 5.0–9.0 |
| Temperature | °C | 25–32 |
| pH | — | 6.5–8.5 |
| Turbidity | NTU | 1–50 |
| TDS | µS/cm (quantity/unit to confirm) | 50–800 |

### Sensor history

**Download Excel** on History exports all snapshots matching the station filter across every page, with Philippine capture times, measurement units, and blank cells for unavailable readings. The collector records value changes while the server runs, even with the browser closed. Overview shows recent dissolved-oxygen captures in a scrolling row; History shows ten snapshots per page and graphs the selected parameter. The graph breaks at unavailable readings and when more than 45 seconds pass between saved captures.

With GPS tracking enabled, grouping uses a 30 m radius and two minutes of continuous observations; coordinates unchanged for five minutes are flagged as unverified. For localhost testing, **Delete** on a Sensor Snapshots row or **Delete all snapshots** on the first page of all readings removes saved SQLite snapshots through the latest capture shown when you confirm. Collection continues afterward. Run the site as a persistent Node process so it can collect between visits.

### 3D station map

Overview shows a reference map of Sampaloc Lake. With GPS tracking enabled, select **Device GPS** or a recorded station to plot its coordinates; the test point at `/dashboard?map=test` is display only. The browser needs internet access for map tiles and WebGL for rendering. An OpenStreetMap link is available as a fallback when the interactive view cannot load.

### Demo mode

Set `DASHBOARD_DATA_SOURCE=demo` in `.env.local` to run the original simulated station dashboard with playback, charts, date filters, and illustrative model panels.

## Firmware

- Arduino Nano: `firmware/nano/nano.ino`
- ESP32: `firmware/ESP/ESP.ino` — uses OneWire, DallasTemperature, NeoGPS, LiquidCrystal I2C, WiFiManager, and the Firebase Arduino Client Library for ESP8266 and ESP32.

Copy `firmware/ESP/secrets.example.h` to `firmware/ESP/secrets.h` (ignored by Git), set a Wi-Fi setup portal password, and enter the current device Firebase token. On a 4 MB ESP32 Dev Module, select **Tools → Partition Scheme → Minimal SPIFFS (1.9MB APP with OTA/128KB SPIFFS)**; the sketch needs about 1.37 MB of program storage with ESP32 Arduino core 3.3.11.

The ESP32 reads `/LSPU_WATER_QUALITY/Settings` and updates `/LSPU_WATER_QUALITY/Data`. A cleaned single-device export is in `firmware/firebase-export.json`. To remove legacy chart links from a deployed database, delete only `pHLink`, `DOLink`, `TDSLink`, `TurbidityLink`, and `TemperatureLink` under that device's `Settings`.

## Project structure

```text
app/                  Next.js App Router pages, layouts, and CSS
  (landing)/           Public landing page
  dashboard/           Home, history, prediction, regression routes
  api/                 Firebase reading and history/export endpoints
components/            Charts, dashboard cards, map, rails, status
  landing/             Landing-page sections
lib/                   Firebase adapters, history store, mock data, units
firmware/              Arduino Nano and ESP32 sketches
public/images/         Lake photo and team portraits (see ATTRIBUTION.txt)
tests/                 node:test suites
PLAN.md                Planning record and outstanding decisions
```

## Verification

```powershell
npm.cmd test
npm.cmd run typecheck
npm.cmd run build
```

## Limitations and open decisions

- **Models are not fitted.** Prediction and regression panels need an approved model artifact; displayed sample values are illustrative, not scientific results.
- **The Firebase record has no timestamps or station IDs**, so exact capture time and station identity cannot be recovered from a single snapshot. The website's collector supplies its own capture times.
- **TDS and turbidity units must be confirmed** before thresholds are treated as authoritative. The paper states µS/cm for the TDS probe output and NTU for turbidity, while TDS in ppm is computed during analysis.
- **GPS station grouping is off by default** and is a heuristic, not verified sampling locations.
- **Readings are not live in the strict sense** — they appear after the device uploads them, and one prototype visits fixed stations rather than sampling simultaneously.
- **Ranges are provisional** and do not rate the lake as safe; missing or invalid values are shown as unavailable rather than classified.
- The sensor drawing on the landing page is a concept illustration; prototype photos, individual researcher roles, and manuscript-backed copy have not been supplied.
- This is a student thesis and supplementary information only.

Full plan and outstanding decisions: [PLAN.md](PLAN.md).

## Team

Student researchers, LSPU Santa Cruz — BS Computer Engineering:

- Jimenez, Kenizzite D.
- Reyes, Nathaniel E.
- Santos, Kyron H.
- Silvestre, Jomari G.

## Acknowledgments and attribution

- Lake photograph: *Panorama of Sampalok Lake, San Pablo City* by [Ralff Nestor Nacor](https://commons.wikimedia.org/wiki/File:Panorama_of_Sampalok_Lake,_San_Pablo_City,_Laguna.jpg), [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The original is stored unchanged in `public/images/`; see [ATTRIBUTION.txt](public/images/ATTRIBUTION.txt).
- The supplied original HTML and `handoff.md` were used as design references; confirmed range wording from the project conversation takes precedence over their Acceptable/Not Acceptable labels.
- Map tiles by [OpenFreeMap](https://openfreemap.org/) via [MapLibre GL JS](https://maplibre.org/).
- README structure follows the patterns catalogued in [matiassingers/awesome-readme](https://github.com/matiassingers/awesome-readme).

No license file has been added to this repository yet; contact the team for reuse terms.
