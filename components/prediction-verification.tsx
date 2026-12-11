"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { HORIZON_LABELS, type ForecastHorizon } from "../lib/do-forecast";
import type { Score } from "../lib/forecast-score";
import { formatCaptureClock, formatCaptureTime } from "../lib/pht-time";

type VerifiedPoint = {
  createdAt: number;
  targetTime: number;
  day: string;
  forecast: number;
  persistence: number;
  actual: number;
  error: number;
};

type VerifyState =
  | { status: "loading" }
  | { status: "error" }
  | {
      status: "ready";
      pendingCount: number;
      unscoredCount: number;
      points: VerifiedPoint[];
      score: Score;
    };

export default function PredictionVerification({ horizon }: { horizon: ForecastHorizon }) {
  const [state, setState] = useState<VerifyState>({ status: "loading" });
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [downloading, setDownloading] = useState(false);
  const horizonLabel = HORIZON_LABELS[horizon];

  async function downloadExcel() {
    setDownloading(true);
    try {
      const res = await fetch(`/api/prediction/verify/export?horizon=${horizon}`, { cache: "no-store" });
      if (!res.ok) throw new Error("Export failed");
      const disp = res.headers.get("Content-Disposition") ?? "";
      const match = /filename="([^"]+)"/.exec(disp);
      const filename = match?.[1] ?? `sampaloc-lake-do-verification-${horizon}m.xlsx`;
      const url = URL.createObjectURL(await res.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      // Ignore transient download errors
    } finally {
      setDownloading(false);
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    setHoverIdx(null);

    const load = async () => {
      try {
        const res = await fetch(`/api/prediction/verify?horizon=${horizon}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        const data = await res.json();
        if (controller.signal.aborted) return;
        if (data?.ok) {
          setState({
            status: "ready",
            pendingCount: data.pendingCount ?? 0,
            unscoredCount: data.unscoredCount ?? 0,
            points: data.points ?? [],
            score: data.score,
          });
        } else {
          setState({ status: "error" });
        }
      } catch {
        if (!controller.signal.aborted) setState({ status: "error" });
      } finally {
        if (!controller.signal.aborted) timer = setTimeout(load, 60_000);
      }
    };

    void load();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [horizon]);

  if (state.status === "loading") {
    return (
      <section className="card pred-verify" aria-label="Forecast verification">
        <span className="lbl">Verification · Predicted vs. Actual ({horizonLabel})</span>
        <p className="muted-note">Loading logged forecast comparisons…</p>
      </section>
    );
  }

  if (state.status === "error") {
    return (
      <section className="card pred-verify" aria-label="Forecast verification">
        <span className="lbl">Verification · Predicted vs. Actual ({horizonLabel})</span>
        <p className="muted-note">Verification data is unavailable right now.</p>
      </section>
    );
  }

  const { points, score, pendingCount } = state;

  if (points.length === 0) {
    return (
      <section className="card pred-verify" aria-label="Forecast verification">
        <span className="lbl">Verification · Predicted vs. Actual ({horizonLabel})</span>
        <p className="muted-note">
          No matched {horizonLabel} forecast pairs yet.
          {pendingCount > 0
            ? ` ${pendingCount} logged ${pendingCount === 1 ? "forecast is" : "forecasts are"} waiting for target time to arrive.`
            : ` Forecasts log automatically every 5 minutes during valid hours; the first comparison appears once ${horizonLabel} has elapsed.`}
        </p>
      </section>
    );
  }

  const allY = points.flatMap((p) => [p.actual, p.forecast]);
  const minY = Math.min(...allY, 5.0);
  const maxY = Math.max(...allY, 9.0);
  const padY = (maxY - minY) * 0.12 || 0.5;
  const lowY = Math.max(0, minY - padY);
  const highY = maxY + padY;
  const W = 680;
  const H = 250;
  const L = 46;
  const R = W - 16;
  const T = 16;
  const B = H - 30;
  const px = (i: number) => (points.length === 1 ? (L + R) / 2 : L + (i / (points.length - 1)) * (R - L));
  const py = (v: number) => B - ((v - lowY) / (highY - lowY || 1)) * (B - T);

  const actualPath = points.map((p, i) => `${i === 0 ? "M" : "L"}${px(i).toFixed(1)},${py(p.actual).toFixed(1)}`).join(" ");
  const forecastPath = points.map((p, i) => `${i === 0 ? "M" : "L"}${px(i).toFixed(1)},${py(p.forecast).toFixed(1)}`).join(" ");
  const bandTop = Math.max(T, Math.min(B, py(9.0)));
  const bandBottom = Math.max(T, Math.min(B, py(5.0)));
  const active = hoverIdx !== null ? points[hoverIdx] : null;
  const recentRows = [...points].reverse().slice(0, 8);

  return (
    <section className="card pred-verify" aria-label={`Predicted vs Actual DO verification (${horizonLabel})`}>
      <div className="pred-verify-head">
        <div>
          <span className="lbl">Verification · Predicted vs. Actual ({horizonLabel})</span>
          <p className="muted-note">
            Live accuracy of logged {horizonLabel} forecasts matched against recorded Sampaloc Lake DO snapshots
            {pendingCount > 0 ? ` · ${pendingCount} pending` : ""}
          </p>
        </div>
        <button className="btn pred-verify-export" type="button" disabled={downloading} onClick={() => void downloadExcel()}>
          {downloading ? "Preparing Excel…" : "Download Excel"}
        </button>
      </div>

      <div className="reg-kpis pred-verify-kpis">
        <div className="reg-kpi" style={{ "--i": 0 } as CSSProperties}>
          <span>Model RMSE</span>
          <strong>{score.model.rmse !== null ? score.model.rmse.toFixed(2) : "—"}<small> mg/L</small></strong>
        </div>
        <div className="reg-kpi" style={{ "--i": 1 } as CSSProperties}>
          <span>Persistence RMSE</span>
          <strong>{score.persistence.rmse !== null ? score.persistence.rmse.toFixed(2) : "—"}<small> mg/L</small></strong>
        </div>
        <div className="reg-kpi" style={{ "--i": 2 } as CSSProperties}>
          <span>Model MAE</span>
          <strong>{score.model.mae !== null ? score.model.mae.toFixed(2) : "—"}<small> mg/L</small></strong>
        </div>
        <div className="reg-kpi" style={{ "--i": 3 } as CSSProperties}>
          <span>Beat Persistence</span>
          <strong>{score.modelWins !== null ? `${Math.round(score.modelWins * 100)}%` : "—"}<small> ({score.model.n} pairs)</small></strong>
        </div>
      </div>

      <div className="reg-trend-wrap">
        <svg
          className="reg-trend-svg"
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label={`Actual vs predicted dissolved oxygen trend for ${horizonLabel} horizon`}
          tabIndex={0}
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const rel = ((e.clientX - rect.left) / rect.width) * W;
            const idx = points.length === 1
              ? 0
              : Math.max(0, Math.min(points.length - 1, Math.round(((rel - L) / (R - L)) * (points.length - 1))));
            setHoverIdx(idx);
          }}
          onMouseLeave={() => setHoverIdx(null)}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") setHoverIdx((i) => (i === null ? 0 : Math.min(points.length - 1, i + 1)));
            else if (e.key === "ArrowLeft") setHoverIdx((i) => (i === null ? points.length - 1 : Math.max(0, i - 1)));
            else if (e.key === "Escape") setHoverIdx(null);
          }}
        >
          {bandBottom > bandTop && (
            <rect x={L} y={bandTop} width={R - L} height={bandBottom - bandTop} className="chart-normal-band" />
          )}
          {[0, 0.5, 1].map((f) => {
            const val = lowY + (highY - lowY) * f;
            const y = py(val);
            return (
              <g key={f}>
                <line x1={L} y1={y} x2={R} y2={y} stroke="var(--ln)" strokeDasharray="3 3" />
                <text x={L - 8} y={y + 3} textAnchor="end" fontSize="10" fill="var(--mu)">
                  {val.toFixed(1)}
                </text>
              </g>
            );
          })}
          {points.length > 1 && (
            <>
              <path d={actualPath} fill="none" stroke="var(--or)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
              <path d={forecastPath} fill="none" stroke="var(--tx)" strokeWidth="2" strokeDasharray="5 4" strokeLinejoin="round" strokeLinecap="round" />
            </>
          )}
          {points.map((p, i) => (
            <g key={`${p.targetTime}-${i}`}>
              <circle cx={px(i)} cy={py(p.actual)} r={hoverIdx === i ? 4.5 : 2.5} fill="var(--or)" />
              <circle cx={px(i)} cy={py(p.forecast)} r={hoverIdx === i ? 4 : 2} fill="var(--tx)" />
            </g>
          ))}
          {hoverIdx !== null && active && (
            <line x1={px(hoverIdx)} y1={T} x2={px(hoverIdx)} y2={B} stroke="var(--mu)" strokeDasharray="2 2" />
          )}
          <text x={L} y={H - 8} textAnchor="start" fontSize="10" fill="var(--mu)">
            {formatCaptureClock(points[0].targetTime)}
          </text>
          {points.length > 1 && (
            <text x={R} y={H - 8} textAnchor="end" fontSize="10" fill="var(--mu)">
              {formatCaptureClock(points[points.length - 1].targetTime)}
            </text>
          )}
        </svg>

        {active && (
          <div className="chart-tooltip" role="status">
            <strong>{active.actual.toFixed(2)} mg/L actual</strong>
            <span>
              Predicted {active.forecast.toFixed(2)} mg/L ({active.error >= 0 ? "+" : ""}
              {active.error.toFixed(2)}) · Persistence {active.persistence.toFixed(2)}
            </span>
            <span>{formatCaptureTime(active.targetTime)} PHT</span>
          </div>
        )}
      </div>

      <div className="chart-legend">
        <span><i className="legend-line" /> Actual DO</span>
        <span><i className="legend-line predicted" /> Predicted DO ({horizonLabel})</span>
        <span><i className="legend-band" /> Normal range (5–9 mg/L)</span>
      </div>

      <div className="history-table-wrap">
        <table className="history-table">
          <caption>Recent verified {horizonLabel} predictions · timestamps in PHT</caption>
          <thead>
            <tr>
              <th>Target time</th>
              <th>Predicted DO</th>
              <th>Actual DO</th>
              <th>Persistence</th>
              <th>Error</th>
            </tr>
          </thead>
          <tbody>
            {recentRows.map((row) => (
              <tr key={`${row.createdAt}-${row.targetTime}`}>
                <td>{formatCaptureTime(row.targetTime)}</td>
                <td>{row.forecast.toFixed(2)} mg/L</td>
                <td>{row.actual.toFixed(2)} mg/L</td>
                <td>{row.persistence.toFixed(2)} mg/L</td>
                <td>{row.error >= 0 ? "+" : ""}{row.error.toFixed(2)} mg/L</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
