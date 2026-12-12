"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useRef, useState, ViewTransition, type ButtonHTMLAttributes, type CSSProperties, type ReactNode } from "react";
import { PARAMETERS as P, parameterLabel } from "../lib/mock-data";
import type { FirebaseResult } from "../lib/firebase-reading";
import Rail from "./rail";
import BrandLogo from "./brand-logo";
import ReadingStatus from "./reading-status";
import StationHistory from "./station-history";
import StationMap from "./station-map";
import PrototypeSection from "./prototype-section";
import PredictionVerification from "./prediction-verification";
import { useStationHistory } from "./use-station-history";
import { useForecast } from "./use-forecast";
import type { MapPreview } from "../lib/map-locations";
import { CAPTURE_UNITS, stationLabel } from "../lib/station-history";
import { formatCaptureClock, formatCaptureTime } from "../lib/pht-time";
import { FORECAST_HORIZONS, HORIZON_LABELS, formatValidWindow, getForecastModel, type ForecastHorizon } from "../lib/do-forecast";
import "../app/dashboard.css";

type Page = "home" | "history" | "prediction" | "regression" | "prototype";
export type DashboardSource = { kind: "firebase"; gpsTracking: boolean } | { kind: "export"; result: FirebaseResult };
type DeviceResult = FirebaseResult | { status: "loading" };
type DashboardState = { source: DashboardSource; device: DeviceResult; go: (page: Page) => void };
const State = createContext<DashboardState | null>(null);
function useDashboard() { return useContext(State)!; }
const href = (page: Page) => page === "home" ? "/dashboard" : `/dashboard/${page}`;
const motionStyle = (index: number): CSSProperties => ({ "--i": index } as CSSProperties);

function Card({ children, index = 0 }: { children: ReactNode; index?: number }) {
  return <div className="card" style={motionStyle(index)}>{children}</div>;
}
function Row({ label, value, detail = "", flashKey }: { label: ReactNode; value: ReactNode; detail?: ReactNode; flashKey?: string | number | null }) {
  const prev = useRef<string | number | null | undefined>(undefined);
  const [flashing, setFlashing] = useState(false);
  useEffect(() => {
    if (flashKey === undefined) return;
    if (prev.current !== undefined && prev.current !== flashKey) {
      setFlashing(true);
      const timer = setTimeout(() => setFlashing(false), 700);
      prev.current = flashKey;
      return () => clearTimeout(timer);
    }
    prev.current = flashKey;
  }, [flashKey]);
  return <div className={flashing ? "row row-updated" : "row"}><span>{label}</span><b>{value}</b><small>{detail}</small></div>;
}
function Tile({ label, value, index = 0, children, style, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { label: ReactNode; value: ReactNode; index?: number }) {
  return <button className="tile" style={{ ...motionStyle(index), ...style }} {...props}><small>{label}</small><b>{value}</b>{children}</button>;
}
function Clock({ live }: { live: boolean }) {
  const [value, setValue] = useState("");
  useEffect(() => {
    const tick = () => {
      const now = new Date();
      const date = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Manila", day: "2-digit", month: "short", year: "numeric" }).format(now);
      const time = formatCaptureClock(now.getTime());
      setValue(`${date} | ${time}`);
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, []);
  return <div className={live ? "clk live" : "clk"}><i /><span>{value || "\u00a0"}</span></div>;
}

const navigation: { page: Page; label: string; icon: ReactNode }[] = [
  { page: "home", label: "Home", icon: <><path d="M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z" /></> },
  { page: "history", label: "History", icon: <><circle cx="12" cy="12" r="8" /><path d="M12 8v4l3 2" /></> },
  { page: "prediction", label: "DO prediction", icon: <><path d="M4 17l5-6 4 3 7-9" /><path d="M16 5h4v4" /></> },
  { page: "regression", label: "Regression", icon: <><circle cx="7" cy="16" r="1.5" /><circle cx="11" cy="12" r="1.5" /><circle cx="15" cy="13" r="1.5" /><circle cx="18" cy="7" r="1.5" /><path d="M4 19 20 5" /></> },
  { page: "prototype", label: "3D Prototype", icon: <><path d="M12 3 4 7.5v9L12 21l8-4.5v-9z" /><path d="M12 12 4 7.5" /><path d="M12 12l8-4.5" /><path d="M12 12v9" /></> },
];

export default function Dashboard({ children, source }: { children: ReactNode; source: DashboardSource }) {
  const router = useRouter(), pathname = usePathname();
  const device = useDeviceReading(source);
  const nav = useRef<HTMLElement>(null);
  const page = pathname.split("/")[2] || "home";
  useEffect(() => {
    const updateDot = () => {
      const active = nav.current?.querySelector<HTMLElement>('[aria-current="page"]');
      const dot = nav.current?.querySelector<HTMLElement>(".dot");
      if (active && dot) { dot.style.width = dot.style.height = active.offsetWidth + "px"; dot.style.transform = `translateX(${active.offsetLeft - 5}px)`; }
    };
    updateDot();
    const observer = new ResizeObserver(updateDot);
    if (nav.current) observer.observe(nav.current);
    return () => observer.disconnect();
  }, [page]);
  function go(target: Page) {
    if (target !== page) router.push(href(target));
  }
  return <State.Provider value={{ source, device, go }}>
    <div className="dashboard-page">
      <div className="panel"><header>
        <Link href="/" className="logo" aria-label="Sampaloc Lake Water Quality Monitoring — landing page"><i aria-hidden="true"><BrandLogo /></i><span>Sampaloc Lake Water Quality Monitoring</span></Link>
        <nav aria-label="Pages" ref={nav}><span className="dot" aria-hidden="true" />
          {navigation.map((item) => <Link key={item.page} href={href(item.page)} className={page === item.page ? "on" : undefined} aria-current={page === item.page ? "page" : undefined} aria-label={item.label} title={item.label}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{item.icon}</svg>
          </Link>)}
        </nav><Clock live={source.kind === "firebase"} />
      </header>
      {source.kind === "export" ? <div className="demo-bar"><span className="demo-badge">Saved export</span>
        <span className="receipt-age" role="status">{deviceStatus[device.status]}</span>
      </div> : null}
      <ViewTransition key={pathname} name="dashboard-content" share="dashboard-crossfade" enter="dashboard-crossfade" default="none">
        <main>{children}</main>
      </ViewTransition></div>
    </div>
  </State.Provider>;
}

const deviceStatus: Record<DeviceResult["status"], string> = {
  loading: "Loading device record",
  ready: "Latest stored record",
  empty: "No device record",
  invalid: "Unrecognized device record",
  unavailable: "Firebase unavailable · retrying",
};

function useDeviceReading(source: DashboardSource): DeviceResult {
  const [live, setLive] = useState<DeviceResult>({ status: "loading" });
  useEffect(() => {
    if (source.kind !== "firebase") return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function refresh() {
      try {
        const response = await fetch("/api/firebase/reading", { cache: "no-store", signal: controller.signal });
        const next = await response.json() as FirebaseResult;
        if (!controller.signal.aborted) setLive(next);
      } catch {
        if (!controller.signal.aborted) setLive({ status: "unavailable" });
      } finally {
        if (!controller.signal.aborted) timer = setTimeout(refresh, 15000);
      }
    }
    void refresh();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [source.kind]);
  return source.kind === "export" ? source.result : live;
}

function HorizonPicker({ value, onChange }: { value: ForecastHorizon; onChange: (next: ForecastHorizon) => void }) {
  return (
    <div className="horizon-picker" role="group" aria-label="Forecast horizon">
      {FORECAST_HORIZONS.map((h) => (
        <button
          key={h}
          type="button"
          className={value === h ? "horizon-btn on" : "horizon-btn"}
          aria-pressed={value === h}
          onClick={() => onChange(h)}
        >
          {HORIZON_LABELS[h]}
        </button>
      ))}
    </div>
  );
}

function ForecastBox({
  horizon: controlledHorizon,
  onHorizonChange,
}: {
  horizon?: ForecastHorizon;
  onHorizonChange?: (h: ForecastHorizon) => void;
} = {}) {
  const { source } = useDashboard();
  const [internalHorizon, setInternalHorizon] = useState<ForecastHorizon>(120);
  const horizon = controlledHorizon ?? internalHorizon;
  const setHorizon = onHorizonChange ?? setInternalHorizon;
  const result = useForecast(source.kind === "firebase", horizon);
  const activeModel = getForecastModel(horizon);
  const horizonLabel = HORIZON_LABELS[horizon];
  const header = (
    <div className="forecast-head">
      <span className="lbl">Predicted DO · experimental</span>
      <HorizonPicker value={horizon} onChange={setHorizon} />
    </div>
  );
  if (result && !result.ok && result.reason.startsWith("Forecast is validated only")) return <div className="forecast-box">
    {header}
    <p className="muted-note" role="status">Forecasts resume at 9:00 AM PHT ({formatValidWindow(activeModel.validHours)}).</p>
  </div>;
  if (!result || !result.ok) return <div className="forecast-box">
    {header}
    <p className="muted-note" role="status">{result?.reason ?? "Loading forecast…"}</p>
  </div>;
  const delta = result.forecast - result.persistence;
  return <div className="forecast-box">
    {header}
    <span className="forecast-value">{result.forecast.toFixed(2)}<small> mg/L</small>
      <ReadingStatus parameter="do" value={result.forecast} />
      <span className="forecast-delta">{delta >= 0 ? "+" : ""}{delta.toFixed(2)} mg/L</span>
    </span>
    <div className="forecast-detail">
      <span><b>Target ({horizonLabel})</b> {formatCaptureTime(result.targetTime)}</span>
      <span><b>Persistence</b> {result.persistence.toFixed(2)} mg/L</span>
      <span><b>Model</b> {result.version}</span>
    </div>
    <small className="forecast-note">Unvalidated {horizonLabel} estimate · compare with persistence.</small>
  </div>;
}

const CORE_PARAMETERS = ["do", "temp", "ph"] as const;
const SECONDARY_PARAMETERS = ["tur", "tds"] as const;

function BatteryStatus({ level }: { level: number | null | undefined }) {
  if (typeof level !== "number") return <span className="reading-status">Unavailable</span>;
  if (level > 100) return <span className="reading-status" data-status="Normal">Charging</span>;
  if (level >= 40) return <span className="reading-status" data-status="Normal">Normal</span>;
  return <span className="reading-status" data-status="Below Normal">Low</span>;
}

export function HomeView({ preview }: { preview: MapPreview }) {
  const { source, device, go } = useDashboard();
  const live = source.kind === "firebase";
  const gpsTracking = source.kind === "firebase" && source.gpsTracking;
  const { page, failed } = useStationHistory("all", undefined, live);
  const recent = page?.entries.slice(0, 8) ?? [];
  const collectionStatus = page?.collection.status;
  const freshness = collectionStatus === "collecting" ? "Collector active" : collectionStatus === "interrupted" ? "Collector stale"
    : collectionStatus === "waiting" ? "Collector waiting" : "Checking collector";
  const lastPollAt = page?.collection.lastPollAt;
  const lowDO = device.status === "ready" && device.reading.do !== null && device.reading.do < P.do.lo ? device.reading.do : null;
  const battery = device.status === "ready" ? device.battery : undefined;
  return <>
    <div className="page-intro"><h1>Overview</h1><span className="chip">Surface · ~0.2–0.3 m</span></div>
    {lowDO !== null && (
      <div className="do-alert" role="alert">
        <strong>Low dissolved oxygen advisory ({lowDO.toFixed(2)} mg/L)</strong>
        <span>Below the {P.do.lo.toFixed(1)} mg/L provisional threshold — notify fish-cage operators and prepare aeration.</span>
      </div>
    )}
    <div className="g overview-grid">
      <Card>
        <span className="lbl">Latest stored readings</span>
        {device.status === "ready" ? <>
          <div className="rows">
            {CORE_PARAMETERS.map((key) => {
              const value = device.reading[key];
              return <Row key={key} label={parameterLabel(key)}
                value={value === null ? "Unavailable" : value.toString() + CAPTURE_UNITS[key]}
                detail={<ReadingStatus parameter={key} value={value} />}
                flashKey={value} />;
            })}
            <Row label="Battery"
              value={typeof battery === "number" ? `${Math.min(100, battery)}%` : "Unavailable"}
              detail={<BatteryStatus level={battery} />}
              flashKey={battery ?? null} />
          </div>
          <details className="secondary-readings">
            <summary>Secondary sensors (Turbidity, TDS)</summary>
            <div className="rows">{SECONDARY_PARAMETERS.map((key) => {
              const value = device.reading[key];
              return <Row key={key} label={parameterLabel(key)}
                value={value === null ? "Offline" : value.toString() + CAPTURE_UNITS[key]}
                detail={value === null ? <span className="reading-status">Optional</span> : <ReadingStatus parameter={key} value={value} />}
                flashKey={value} />;
            })}</div>
          </details>
        </> : <p className="muted-note">{deviceStatus[device.status]}.</p>}
        {live && <p className="muted-note" role="status">
          {freshness}{lastPollAt != null ? ` · last checked ${formatCaptureTime(lastPollAt)} PHT` : ""}
        </p>}
        <ForecastBox />
        {live && <button className="btn" onClick={() => go("history")}>Open history</button>}
      </Card>
      <StationMap key={JSON.stringify(preview)} gpsTracking={gpsTracking} preview={preview} overview={page} failed={failed} />
    </div>
    {live && <section aria-labelledby="recent-captures">
      <div className="section-heading"><h2 id="recent-captures">Recent captures</h2><span>Dissolved oxygen · PHT</span></div>
      {recent.length > 0 ? <Rail label="Recent dissolved oxygen captures">{recent.map((entry) =>
        <Tile key={entry.id} label={formatCaptureTime(entry.capturedAt)}
          value={entry.reading.do === null ? "Unavailable" : `${entry.reading.do} mg/L`}
          onClick={() => go("history")}>{gpsTracking && <small>{stationLabel(entry.stationId)}</small>}</Tile>
      )}</Rail> : <p className="muted-note" role="status">{failed ? "Could not load recent captures. Retrying…" : page ? "Waiting for the first saved reading." : "Loading recent captures…"}</p>}
    </section>}
  </>;
}

export function HistoryView() {
  const { source } = useDashboard();
  if (source.kind === "firebase") return <StationHistory gpsTracking={source.gpsTracking} />;
  return <UnavailableView title="History" message="Connect Firebase to start saving readings." />;
}

export function PredictionView() {
  const { source } = useDashboard();
  const [horizon, setHorizon] = useState<ForecastHorizon>(120);
  return <>
    <div className="page-intro"><h1>DO prediction</h1><span className="chip experimental">Experimental</span></div>
    <div className="pred-grid">
      <Card><ForecastBox horizon={horizon} onHorizonChange={setHorizon} /></Card>
      <Card>
        <span className="lbl">Decision support · DO thresholds</span>
        <div className="rows pred-guide">
          <Row label="< 5.0 mg/L" value="Below Normal" detail="Low-oxygen stress · notify fish-cage operators and prepare aeration" />
          <Row label="5.0–9.0 mg/L" value="Normal" detail="Suitable range for aquatic life · continue routine 15s monitoring" />
          <Row label="> 9.0 mg/L" value="Above Normal" detail="High daytime saturation · monitor for algal bloom and overnight drop" />
        </div>
        <small className="forecast-note">Provisional reference bands for supplementary LGU decision support.</small>
      </Card>
    </div>
    {source.kind === "firebase" && <PredictionVerification horizon={horizon} />}
    <p className="model-details">Multi-horizon estimate from the last ~20 minutes of sensor readings. Valid only during daytime PHT hours. Trained on six days of data and not validated — compare it with the persistence baseline and live verification trend before drawing conclusions.</p>
  </>;
}

const FEATURE_META: Record<string, { label: string; unit: string; digits: number }> = {
  DO_sm: { label: "Dissolved oxygen (5-min avg)", unit: " mg/L", digits: 2 },
  DO: { label: "Dissolved oxygen", unit: " mg/L", digits: 2 },
  pH: { label: "pH", unit: "", digits: 2 },
  Temp: { label: "Temperature (°C)", unit: " °C", digits: 2 },
  NTU: { label: "Turbidity (NTU)", unit: " NTU", digits: 1 },
  TDS: { label: "TDS / EC (µS/cm)", unit: " µS/cm", digits: 0 },
  hour: { label: "Time of day (hour)", unit: "h", digits: 1 },
  dDO15: { label: "15-min DO change", unit: " mg/L", digits: 2 },
  dT15: { label: "15-min temperature change", unit: " °C", digits: 2 },
};

const featureMeta = (feature: string) => FEATURE_META[feature] ?? { label: feature, unit: "", digits: 2 };

export function RegressionView() {
  const [horizon, setHorizon] = useState<ForecastHorizon>(120);
  const [selected, setSelected] = useState(0);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const model = getForecastModel(horizon);
  const horizonLabel = HORIZON_LABELS[horizon];
  const safeIndex = Math.min(selected, model.features.length - 1);
  const activeFeature = model.features[safeIndex];
  const meta = featureMeta(activeFeature);
  const maxAbs = Math.max(...model.coef.map((value) => Math.abs(value)), 0.01);

  const doIdx = model.features.indexOf("DO_sm") >= 0 ? model.features.indexOf("DO_sm") : model.features.indexOf("DO");
  const baseDO = doIdx >= 0 ? model.mean[doIdx] : 6.0;
  const mean = model.mean[safeIndex];
  const scale = model.scale[safeIndex] || 1;
  const coef = model.coef[safeIndex];

  const steps = 24;
  const points = Array.from({ length: steps + 1 }, (_, i) => {
    const z = -2 + (4 * i) / steps;
    const xVal = mean + z * scale;
    const delta = model.intercept + coef * z;
    const baseline = safeIndex === doIdx ? xVal : baseDO;
    return { xVal, delta, predictedDO: baseline + delta };
  });

  const yVals = points.map((p) => p.predictedDO);
  const minY = Math.min(...yVals, 5.0), maxY = Math.max(...yVals, 9.0);
  const padY = (maxY - minY) * 0.12 || 0.5;
  const lowY = Math.max(0, minY - padY), highY = maxY + padY;
  const W = 560, H = 250, L = 46, R = W - 14, T = 16, B = H - 30;
  const px = (i: number) => L + (i / steps) * (R - L);
  const py = (v: number) => B - ((v - lowY) / (highY - lowY || 1)) * (B - T);
  const linePath = points.map((p, i) => `${i === 0 ? "M" : "L"}${px(i).toFixed(1)},${py(p.predictedDO).toFixed(1)}`).join(" ");
  const areaPath = `${linePath} L${px(steps).toFixed(1)},${B} L${px(0).toFixed(1)},${B} Z`;
  const bandTop = Math.max(T, Math.min(B, py(9.0)));
  const bandBottom = Math.max(T, Math.min(B, py(5.0)));
  const activePoint = hoverIdx !== null ? points[hoverIdx] : null;

  return <>
    <div className="page-intro">
      <div><h1>Regression</h1><p>Multiple linear (Ridge) model for {horizonLabel} dissolved oxygen change</p></div>
      <div className="reg-head-controls">
        <HorizonPicker value={horizon} onChange={(next) => { setHorizon(next); setHoverIdx(null); }} />
        <span className="chip experimental">Experimental · unvalidated</span>
      </div>
    </div>
    <div className="reg-kpis">
      <div className="reg-kpi" style={{ "--i": 0 } as CSSProperties}>
        <span>Model LODO RMSE</span>
        <strong>{model.trainedOn.lodoRMSE.toFixed(2)}<small> mg/L</small></strong>
      </div>
      <div className="reg-kpi" style={{ "--i": 1 } as CSSProperties}>
        <span>Persistence RMSE</span>
        <strong>{model.trainedOn.persistenceRMSE.toFixed(3)}<small> mg/L</small></strong>
      </div>
      <div className="reg-kpi" style={{ "--i": 2 } as CSSProperties}>
        <span>Beats persistence</span>
        <strong>{model.trainedOn.beatsPersistenceDays}<small> days</small></strong>
      </div>
      <div className="reg-kpi" style={{ "--i": 3 } as CSSProperties}>
        <span>Training set</span>
        <strong>{model.trainedOn.pairs}<small> pairs · {model.trainedOn.days}d</small></strong>
      </div>
    </div>
    <div className="g reg-grid">
      <Card>
        <div className="reg-card-head">
          <span className="lbl">Predicted DO response trend</span>
          <span className="reg-pill-hint">Select a parameter to inspect its slope</span>
        </div>
        <div className="reg-pills" role="tablist" aria-label="Regression feature">
          {model.features.map((feature, index) => (
            <button key={feature} type="button" role="tab" aria-selected={index === safeIndex}
              className={index === safeIndex ? "reg-pill on" : "reg-pill"}
              onClick={() => { setSelected(index); setHoverIdx(null); }}>
              {featureMeta(feature).label}
            </button>
          ))}
        </div>
        <div className="interactive-chart">
          <div className="chart-legend">
            <span><i className="legend-line" />Predicted {horizonLabel} DO (mg/L)</span>
            <span><i className="legend-band" />Normal DO (5.0–9.0 mg/L)</span>
          </div>
          <svg className="cv reg-trend-svg" viewBox={`0 0 ${W} ${H}`} role="img" tabIndex={0}
            aria-label={`Predicted 2-hour DO trend across ${meta.label}`}
            onPointerMove={(event) => {
              const rect = event.currentTarget.getBoundingClientRect();
              const frac = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
              const svgX = frac * W;
              const idx = Math.round(((svgX - L) / (R - L)) * steps);
              setHoverIdx(Math.max(0, Math.min(steps, idx)));
            }}
            onPointerLeave={() => setHoverIdx(null)} onBlur={() => setHoverIdx(null)}
            onKeyDown={(event) => {
              if (!["ArrowLeft", "ArrowRight", "Home", "End", "Escape"].includes(event.key)) return;
              event.preventDefault();
              if (event.key === "Escape") setHoverIdx(null);
              else if (event.key === "Home") setHoverIdx(0);
              else if (event.key === "End") setHoverIdx(steps);
              else setHoverIdx(Math.max(0, Math.min(steps, (hoverIdx ?? Math.floor(steps / 2)) + (event.key === "ArrowRight" ? 1 : -1))));
            }}>
            <defs>
              <linearGradient id="reg-area-grad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--or)" stopOpacity="0.28" />
                <stop offset="100%" stopColor="var(--or)" stopOpacity="0.02" />
              </linearGradient>
            </defs>
            <g key={`trend-${activeFeature}`} className="reg-trend-plot">
              {bandBottom > bandTop && <rect className="chart-normal-band" x={L} y={bandTop} width={R - L} height={bandBottom - bandTop} />}
              {Array.from({ length: 5 }, (_, t) => lowY + ((highY - lowY) * t) / 4).map((v) => <g key={v}>
                <line x1={L} x2={R} y1={py(v)} y2={py(v)} stroke="var(--ln)" />
                <text x="4" y={py(v) + 4} fill="var(--mu)" fontSize="11">{v.toFixed(1)}</text>
              </g>)}
              <path className="reg-area" d={areaPath} fill="url(#reg-area-grad)" />
              <path className="reg-line" d={linePath} fill="none" stroke="var(--or)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx={px(steps / 2)} cy={py(points[steps / 2].predictedDO)} r="4" fill="var(--card)" stroke="var(--or)" strokeWidth="2.5" />
              {[0, steps / 2, steps].map((tick) => <text key={tick} x={px(tick)} y={H - 8} fontSize="11" fill="var(--mu)"
                textAnchor={tick === 0 ? "start" : tick === steps ? "end" : "middle"}>
                {`${points[tick].xVal.toFixed(meta.digits)}${meta.unit}`}
              </text>)}
            </g>
            {activePoint && hoverIdx !== null && <g>
              <line x1={px(hoverIdx)} x2={px(hoverIdx)} y1={T} y2={B} stroke="var(--tx)" strokeDasharray="3 4" />
              <circle cx={px(hoverIdx)} cy={py(activePoint.predictedDO)} r="5.5" fill="var(--or)" stroke="var(--card)" strokeWidth="2" />
            </g>}
          </svg>
          {activePoint ? <div className="chart-tooltip" role="status">
            <span>{meta.label}: <b>{activePoint.xVal.toFixed(meta.digits)}{meta.unit}</b></span>
            <strong>{activePoint.predictedDO.toFixed(2)} mg/L</strong>
            <span>{activePoint.delta >= 0 ? "+" : ""}{activePoint.delta.toFixed(2)} mg/L vs. baseline</span>
          </div> : <p className="muted-note">Hover or use arrow keys on the chart to inspect predicted 2-hour DO across ±2σ of {meta.label} (other features held at mean).</p>}
        </div>
      </Card>
      <Card>
        <span className="lbl">Feature coefficients (standardized)</span>
        <div className="coef-chart" role="list" aria-label="Standardized regression coefficients by feature">
          {model.features.map((feature, index) => {
            const c = model.coef[index];
            const pct = (Math.abs(c) / maxAbs) * 50;
            const isSelected = index === safeIndex;
            return <button key={feature} type="button" role="listitem"
              className={isSelected ? "coef-row on" : "coef-row"}
              style={{ "--i": index } as CSSProperties}
              onClick={() => { setSelected(index); setHoverIdx(null); }}>
              <span className="coef-name">{featureMeta(feature).label}</span>
              <span className="coef-track" aria-hidden="true">
                <i className="coef-zero" />
                <i className={c >= 0 ? "coef-bar pos" : "coef-bar neg"}
                  style={{ width: `${Math.max(2, pct)}%`, left: c >= 0 ? "50%" : `${50 - Math.max(2, pct)}%` }} />
              </span>
              <span className="coef-val">{`${c >= 0 ? "+" : ""}${c.toFixed(4)}`}</span>
            </button>;
          })}
        </div>
        <span className="lbl">Model details</span>
        <div className="rows">
          <Row label="Version" value={model.version} />
          <Row label="Intercept" value={`${model.intercept >= 0 ? "+" : ""}${model.intercept.toFixed(4)} mg/L`} />
          <Row label="Valid window" value={formatValidWindow(model.validHours)} />
        </div>
        <p className="model-details">Experimental and unvalidated. The artifact estimates the {horizonLabel} change in dissolved oxygen; coefficients apply to standardized features and are not directly comparable across units.</p>
      </Card>
    </div>
  </>;
}

export function PrototypeView() {
  const { device } = useDashboard();
  return <PrototypeSection reading={device.status === "ready" ? device.reading : null} />;
}

function UnavailableView({ title, message }: { title: string; message: string }) {
  return <><div className="page-intro"><h1>{title}</h1></div><Card><p>{message}</p></Card></>;
}
