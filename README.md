# sampaloc-lake-water-quality-dss
Development of an IoT-based Water Quality Monitoring System Using Multivariate Predictive Modeling of Dissolved Oxygen via Regression for Decision Support System of Sampaloc Lake

Next.js recreation of the supplied Sampaloc Lake landing page and dashboard designs. The UI uses native React components, SVG charts and illustrations, the original design tokens, and deterministic sample data.

## Run locally

Use Node.js 24 or newer. In PowerShell:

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

```powershell
npm.cmd test
npm.cmd run typecheck
npm.cmd run build
```

The dashboard previews the included Firebase export by default. To enable live reads, copy `.env.example` to `.env.local`, set `FIREBASE_DATABASE_URL` to the Realtime Database origin (for the supplied device, `https://arduinoproject-7c8cf-default-rtdb.firebaseio.com`), and restart the development server. The app refreshes the read-only `/LSPU_WATER_QUALITY/Data` record about every 15 seconds. It requires read access to that path. Keep firmware credentials out of the web configuration.

Firebase overwrites one record and includes no measurement timestamps or station IDs. `SystemStatus` is the probe cycle stage. `An_Val0` through `An_Val3` contain pH, dissolved oxygen, the TDS probe reading, and turbidity, respectively. The paper's calibration procedure specifies electrical conductivity (µS/cm) as the TDS probe's firmware output and NTU for turbidity. The paper calculates TDS in ppm separately during analysis. Prediction and regression need a fitted model.

## Sensor history

**Download Excel** in History exports all snapshots matching the station filter across every page. The workbook includes Philippine capture times, measurement units and blank cells for unavailable readings.

With `FIREBASE_DATABASE_URL` configured, the Node server checks Firebase about every 15 seconds and records changes in the sensor values. Collection runs while the server is up, even with the browser closed. Overview shows recent dissolved oxygen captures in a scrolling row. History shows ten snapshots per page and graphs the selected parameter. The graph breaks at unavailable readings and when more than 45 seconds pass between saved captures.

GPS station grouping is disabled by default. Set `GPS_STATION_TRACKING=1` and restart the server to collect coordinate changes and display location fields and station filters. When enabled, grouping uses a 30 m radius and two minutes of continuous observations. Coordinates unchanged for five minutes are flagged as unverified.

The history is stored in a SQLite database under the ignored `.data` directory. Set `GPS_HISTORY_DIR` to a persistent writable directory when hosting the website. Run the site as a persistent Node process so it can collect between visits. The collector reads Firebase and writes its history to SQLite. Restart the server after changing its Firebase or storage configuration.

For localhost testing with `npm.cmd run dev`, use **Delete** on a Sensor Snapshots row or **Delete all snapshots** on the first page of all readings. Bulk deletion removes saved SQLite snapshots through the latest capture shown when you confirm. Collection continues afterward.

### Test GPS in the 3D station map

Overview shows a reference map of Sampaloc Lake. With GPS tracking enabled, select **Device GPS** or a recorded station to plot its coordinates. The test point at `/dashboard?map=test` is display only.

The map uses [OpenFreeMap](https://openfreemap.org/) and MapLibre GL JS. It starts tilted and shows 3D buildings where the basemap has building data. The browser needs internet access for the tiles and WebGL for rendering. The map loads without an account or API key.

Set `DASHBOARD_DATA_SOURCE=demo` in `.env.local` to run the original simulated station dashboard. It includes playback, charts, date filters and illustrative model panels.

## Firmware

Open `firmware/nano/nano.ino` for the Arduino Nano and `firmware/ESP/ESP.ino` for the ESP32. The ESP32 sketch uses OneWire, DallasTemperature, NeoGPS, LiquidCrystal I2C, WiFiManager and Firebase Arduino Client Library for ESP8266 and ESP32. Copy `firmware/ESP/secrets.example.h` to `firmware/ESP/secrets.h`, set a Wi-Fi setup portal password, and enter the current device Firebase token. `secrets.h` is ignored by Git.

On a standard 4 MB ESP32 Dev Module, select **Tools → Partition Scheme → Minimal SPIFFS (1.9MB APP with OTA/128KB SPIFFS)**. The firmware requires about 1.37 MB of program storage with ESP32 Arduino core 3.3.11.

The ESP32 reads `/LSPU_WATER_QUALITY/Settings` and updates `/LSPU_WATER_QUALITY/Data`. The cleaned `firmware/firebase-export.json` contains one device's data and calibration settings. To remove legacy chart links from a deployed Firebase database, delete only `pHLink`, `DOLink`, `TDSLink`, `TurbidityLink` and `TemperatureLink` under that device's `Settings`.

The interface uses concise labels, expandable model details, softly fading graphs with solid fills, and short staggered card entrances. Light/dark mode follows the system preference and interpolates the shared color palette over 450 ms, including chart colors. Dashboard navigation crossfades content using React ViewTransition when supported, without delaying navigation or restarting the old page’s cards. Bottom tile rows scroll automatically in a seamless loop and pause on hover or keyboard focus. Their animation does not restart on data updates. Reduced motion disables theme/reveal animations and uses manual scrolling with no duplicate items. History filter changes replay the graph reveal; station and playback updates keep cards in place.

The landing page includes a credited photograph of Sampaloc Lake, an intended-system flow diagram, and the four confirmed student researchers with their institutional attribution. The sensor drawing is a concept illustration; actual prototype photos, individual researcher roles, contacts, and manuscript-backed copy have not been supplied. Photo attribution and license are included beside the image and in `public/images/ATTRIBUTION.txt`.

The original HTML and `handoff.md` were used as design references. The confirmed range wording from this conversation takes precedence over their Acceptable/Not Acceptable labels.

Full plan and outstanding decisions: [PLAN.md](PLAN.md).
