"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useRef, useState, ViewTransition, type ButtonHTMLAttributes, type CSSProperties, type ReactNode } from "react";
import { PARAMETERS as P, PARAMETER_KEYS } from "../lib/mock-data";
import type { FirebaseResult } from "../lib/firebase-reading";
import Rail from "./rail";
import ReadingStatus from "./reading-status";
import StationHistory from "./station-history";
import StationMap from "./station-map";
import { useStationHistory } from "./use-station-history";
import { useForecast } from "./use-forecast";
import type { MapPreview } from "../lib/map-locations";
import { CAPTURE_UNITS, stationLabel } from "../lib/station-history";
import { formatCaptureClock, formatCaptureTime } from "../lib/pht-time";
import model from "../lib/models/do-model-v1.json";
import "../app/dashboard.css";

type Page = "home" | "history" | "prediction" | "regression";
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
function Row({ label, value, detail = "" }: { label: ReactNode; value: ReactNode; detail?: ReactNode }) {
  return <div className="row"><span>{label}</span><b>{value}</b><small>{detail}</small></div>;
}
function Tile({ label, value, index = 0, children, style, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { label: ReactNode; value: ReactNode; index?: number }) {
  return <button className="tile" style={{ ...motionStyle(index), ...style }} {...props}><small>{label}</small><b>{value}</b>{children}</button>;
}
function Clock() {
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
  return <div className="clk"><i /><span>{value || "\u00a0"}</span></div>;
}

const navigation: { page: Page; label: string; icon: ReactNode }[] = [
  { page: "home", label: "Home", icon: <><path d="M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z" /></> },
  { page: "history", label: "History", icon: <><circle cx="12" cy="12" r="8" /><path d="M12 8v4l3 2" /></> },
  { page: "prediction", label: "DO prediction", icon: <><path d="M4 17l5-6 4 3 7-9" /><path d="M16 5h4v4" /></> },
  { page: "regression", label: "Regression", icon: <><circle cx="7" cy="16" r="1.5" /><circle cx="11" cy="12" r="1.5" /><circle cx="15" cy="13" r="1.5" /><circle cx="18" cy="7" r="1.5" /><path d="M4 19 20 5" /></> },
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
        <Link href="/" className="logo" aria-label="Sampaloc Lake — landing page"><i />Sampaloc Lake</Link>
        <nav aria-label="Pages" ref={nav}><span className="dot" aria-hidden="true" />
          {navigation.map((item) => <Link key={item.page} href={href(item.page)} className={page === item.page ? "on" : undefined} aria-current={page === item.page ? "page" : undefined} aria-label={item.label} title={item.label}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{item.icon}</svg>
          </Link>)}
        </nav><Clock />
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

function ForecastBox() {
  const { source } = useDashboard();
  const result = useForecast(source.kind === "firebase");
  if (result && !result.ok && result.reason.startsWith("Forecast is validated only")) return <div className="forecast-box">
    <span className="lbl">Predicted DO · experimental</span>
    <p className="muted-note" role="status">Forecasts resume at 9:00 AM PHT.</p>
  </div>;
  if (!result || !result.ok) return <div className="forecast-box">
    <span className="lbl">Predicted DO · experimental</span>
    <p className="muted-note" role="status">{result?.reason ?? "Loading forecast…"}</p>
  </div>;
  const delta = result.forecast - result.persistence;
  return <div className="forecast-box">
    <span className="lbl">Predicted DO · experimental</span>
    <span className="forecast-value">{result.forecast.toFixed(2)}<small> mg/L</small>
      <ReadingStatus parameter="do" value={result.forecast} />
      <span className="forecast-delta">{delta >= 0 ? "+" : ""}{delta.toFixed(2)} mg/L</span>
    </span>
    <div className="forecast-detail">
      <span><b>Target</b> {formatCaptureTime(result.targetTime)}</span>
      <span><b>Persistence</b> {result.persistence.toFixed(2)} mg/L</span>
      <span><b>Model</b> {result.version}</span>
    </div>
    <small className="forecast-note">Unvalidated two-hour estimate · compare with persistence.</small>
  </div>;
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
  return <>
    <div className="page-intro"><h1>Overview</h1></div>
    <div className="g overview-grid">
      <Card>
        <span className="lbl">Latest stored readings</span>
        {device.status === "ready" ?
          <div className="rows">{PARAMETER_KEYS.map((key) => {
            const value = device.reading[key];
            return <Row key={key} label={key === "tds" ? "TDS (EC)" : P[key].n}
              value={value === null ? "Unavailable" : value.toString() + CAPTURE_UNITS[key]}
              detail={<ReadingStatus parameter={key} value={value} />} />;
          })}</div>
          : <p className="muted-note">{deviceStatus[device.status]}.</p>}
        {live && <p className="muted-note" role="status">{freshness}{lastPollAt != null ? ` · last checked ${formatCaptureTime(lastPollAt)} PHT` : ""}</p>}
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
  return <>
    <div className="page-intro"><h1>DO prediction</h1><span className="chip experimental">Experimental</span></div>
    <Card><ForecastBox /></Card>
    <p className="model-details">Two-hour-ahead estimate from the last ~20 minutes of sensor readings. Valid only for 9:00 AM–2:00 PM inputs (Asia/Manila). Trained on six days of data and not validated — compare it with the persistence baseline before drawing conclusions.</p>
  </>;
}

const FEATURE_LABELS: Record<string, string> = {
  DO_sm: "Dissolved oxygen (5-min avg)",
  DO: "Dissolved oxygen",
  pH: "pH",
  Temp: "Temperature (°C)",
  NTU: "Turbidity (NTU)",
  TDS: "TDS / EC (µS/cm)",
  hour: "Time of day (hour)",
  dDO15: "15-min DO change",
  dT15: "15-min temperature change",
};

const featureLabel = (feature: string) => FEATURE_LABELS[feature] ?? feature;

export function RegressionView() {
  const maxAbs = Math.max(...model.coef.map((value) => Math.abs(value)), 0.01);
  const rowH = 28, padY = 10, labelW = 190, valW = 64, barArea = 340, width = labelW + barArea + valW;
  const zeroX = labelW + barArea / 2, halfBar = barArea / 2 - 8;
  const height = padY * 2 + model.features.length * rowH;
  return <>
    <div className="page-intro"><h1>Regression</h1><span className="chip experimental">Experimental · unvalidated</span></div>
    <Card>
      <span className="lbl">Fitted model</span>
      <div className="rows">
        <Row label="Version" value={model.version} />
        <Row label="Training data" value={`${model.trainedOn.days} days · ${model.trainedOn.pairs} pairs`} />
        <Row label="Intercept" value={model.intercept.toFixed(4)} />
      </div>
      <span className="lbl">Feature coefficients</span>
      <svg className="coef-chart" viewBox={`0 0 ${width} ${height}`} role="img"
        aria-label="Standardized regression coefficients by feature">
        <line x1={zeroX} x2={zeroX} y1={padY} y2={height - padY} stroke="var(--ln)" strokeDasharray="3 3" />
        {model.features.map((feature, index) => {
          const coef = model.coef[index];
          const y = padY + index * rowH;
          const barW = (Math.abs(coef) / maxAbs) * halfBar;
          const x = coef >= 0 ? zeroX : zeroX - barW;
          return <g key={feature}>
            <text x={labelW - 10} y={y + 18} textAnchor="end" fill="var(--tx)" fontSize="12">{featureLabel(feature)}</text>
            <rect x={x} y={y + 6} width={Math.max(2, barW)} height={14} rx="3"
              fill={coef >= 0 ? "var(--or)" : "var(--tx)"} fillOpacity={coef >= 0 ? 1 : 0.45} />
            <text x={labelW + barArea + 8} y={y + 18} fill="var(--mu)" fontSize="11">
              {`${coef >= 0 ? "+" : ""}${coef.toFixed(4)}`}
            </text>
          </g>;
        })}
      </svg>
      <div className="rows">
        {model.features.map((feature, index) => <Row key={feature} label={featureLabel(feature)} value={`${model.coef[index] >= 0 ? "+" : ""}${model.coef[index].toFixed(4)}`} />)}
      </div>
      <span className="lbl">Leave-one-day-out evaluation</span>
      <div className="rows">
        <Row label="Model RMSE" value={`${model.trainedOn.lodoRMSE.toFixed(2)} mg/L`} />
        <Row label="Persistence RMSE" value={`${model.trainedOn.persistenceRMSE.toFixed(3)} mg/L`} />
        <Row label="Days beating persistence" value={model.trainedOn.beatsPersistenceDays} />
      </div>
      <p className="model-details">Experimental and unvalidated. The artifact estimates the two-hour change in dissolved oxygen; coefficients apply to standardized features and are not directly comparable across units.</p>
    </Card>
  </>;
}

function UnavailableView({ title, message }: { title: string; message: string }) {
  return <><div className="page-intro"><h1>{title}</h1></div><Card><p>{message}</p></Card></>;
}
