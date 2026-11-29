"use client";

import { useEffect, useRef, useState } from "react";
import { PARAMETERS, dateInput, formatTime, formatValue, nearestPoint, rangeStatus, unit, type Parameter } from "../lib/mock-data";
import { CAPTURE_UNITS, MAX_COLLECTION_GAP_MS } from "../lib/station-history";
import { formatCaptureClock, formatCaptureTime } from "../lib/pht-time";

const axisNumber = new Intl.NumberFormat("en-PH", { maximumFractionDigits: 3 });

export default function InteractiveChart({
  parameter = "do", values, timestamps, predictions = [], label, revealKey = parameter, captured = false, pointsOnly = false,
}: {
  parameter?: Parameter; values: (number | null)[]; timestamps: number[]; predictions?: number[]; label: string;
  revealKey?: string; captured?: boolean; pointsOnly?: boolean;
}) {
  const ref = useRef<SVGSVGElement>(null);
  const [{ width, height }, setSize] = useState({ width: 640, height: 330 });
  const [active, setActive] = useState<number | null>(null);
  const hasValues = values.some((value) => value !== null);
  useEffect(() => {
    const svg = ref.current;
    if (!svg) return;
    const observer = new ResizeObserver(() => {
      if (svg.clientWidth && svg.clientHeight) setSize({ width: svg.clientWidth, height: svg.clientHeight });
    });
    observer.observe(svg);
    return () => observer.disconnect();
  }, [hasValues]);

  const p = PARAMETERS[parameter];
  if (!hasValues) return <div className="empty-chart">
    <strong>{captured ? `No captured ${p.n} values` : "No samples"}</strong>
    <p>{captured ? "Select another parameter or browse older captures." : "Change the date range."}</p>
  </div>;

  const all = [...values, ...predictions];
  const valid = all.filter((value): value is number => value !== null);
  const times = [...timestamps, ...predictions.map((_, index) => timestamps[timestamps.length - 1] + (index + 1) * 20 * 60000)];
  const min = Math.min(...valid), max = Math.max(...valid);
  const padding = (max - min) * .12 || Math.max(Math.abs(min) * .05, .01);
  const low = captured ? (min >= 0 ? Math.max(0, min - padding) : min - padding) : Math.min(p.y[0], min);
  const high = captured ? max + padding : Math.max(p.y[1], max);
  const left = captured ? 56 : 40, right = width - 12, top = 16, bottom = height - 32;
  const start = times[0], end = times[times.length - 1];
  const x = (index: number) => left + (end === start ? .5 : (times[index] - start) / (end - start)) * (right - left);
  const y = (value: number) => bottom - (value - low) / (high - low || 1) * (bottom - top);
  const connected = (index: number, neighbor: number) => values[neighbor] != null &&
    (!captured || Math.abs(timestamps[index] - timestamps[neighbor]) <= MAX_COLLECTION_GAP_MS);
  const line = pointsOnly ? "" : values.map((value, index) => value === null ? "" :
    `${connected(index, index - 1) ? "L" : "M"}${x(index)},${y(value)}`).join(" ");
  const last = values.at(-1);
  const future = predictions.length && last != null ? [last, ...predictions].map((value, index) =>
    `${index ? "L" : "M"}${x(values.length - 1 + index)},${y(value)}`).join(" ") : "";
  const index = active === null ? null : Math.min(active, all.length - 1);
  const inspected = index === null ? null : all[index];
  const tickIndices = [...new Set([0, Math.floor((times.length - 1) / 2), times.length - 1])];
  const timeLabel = captured ? formatCaptureTime : formatTime;
  const tickLabel = captured && dateInput(start) === dateInput(end) ? formatCaptureClock : formatTime;
  const suffix = captured ? CAPTURE_UNITS[parameter] : unit(parameter);
  const readingLabel = captured ? "Captured reading" : "Sample";
  const showValue = (value: number | null) => value === null ? "Unavailable" : (captured ? value : formatValue(parameter, value)) + suffix;

  return <div className="interactive-chart">
    <div className="chart-legend">
      <span><i className={pointsOnly ? "legend-point" : "legend-line"} />{readingLabel}{captured && suffix ? ` (${suffix.trim()})` : ""}</span>
      {predictions.length > 0 && <span><i className="legend-line predicted" />Demo estimate</span>}
      {!captured && <span><i className="legend-band" />Normal {p.lo}–{p.hi}{unit(parameter)}</span>}
    </div>
    <svg ref={ref} className="cv" viewBox={`0 0 ${width} ${height}`} role="img" tabIndex={0}
      aria-label={`${label}. Hover or tap for values. Use left and right arrows to inspect readings.`}
      onPointerMove={(event) => {
        const rect = event.currentTarget.getBoundingClientRect();
        const fraction = Math.max(0, Math.min(1, (event.clientX - rect.left - left) / (right - left)));
        setActive(nearestPoint(times, start + fraction * (end - start)));
      }}
      onPointerLeave={() => setActive(null)} onBlur={() => setActive(null)}
      onKeyDown={(event) => {
        if (!["ArrowLeft", "ArrowRight", "Home", "End", "Escape"].includes(event.key)) return;
        event.preventDefault();
        if (event.key === "Escape") setActive(null);
        else if (event.key === "Home") setActive(0);
        else if (event.key === "End") setActive(all.length - 1);
        else setActive(Math.max(0, Math.min(all.length - 1, (index ?? 0) + (event.key === "ArrowRight" ? 1 : -1))));
      }}>
      <g key={`plot-${revealKey}`} className="chart-plot">
        {!captured && <rect x={left} y={y(p.hi)} width={Math.max(0, right - left)} height={y(p.lo) - y(p.hi)} fill="var(--ort)" />}
        {Array.from({ length: 5 }, (_, tick) => low + (high - low) * tick / 4).map((value) => <g key={value}>
          <line x1={left} x2={right} y1={y(value)} y2={y(value)} stroke="var(--ln)" />
          <text x="2" y={y(value) + 4} fill="var(--mu)" fontSize="11">{captured ? axisNumber.format(value) : value.toFixed(p.d ? 1 : 0)}</text>
        </g>)}
        {!captured && [p.lo, p.hi].map((value) => <line key={value} x1={left} x2={right} y1={y(value)} y2={y(value)} stroke="var(--mu)" strokeDasharray="5 4" />)}
        {!captured && line && <path d={`${line} L${x(values.length - 1)},${bottom} L${x(0)},${bottom} Z`} fill="var(--or)" fillOpacity=".1" />}
        {line && <path d={line} fill="none" stroke="var(--or)" strokeWidth="3" strokeLinejoin="round" />}
        {values.map((value, i) => value !== null && (pointsOnly || (!connected(i, i - 1) && !connected(i, i + 1))) &&
          <circle key={i} cx={x(i)} cy={y(value)} r="4" fill="var(--or)" />)}
        {future && <path d={future} fill="none" stroke="var(--tx)" strokeWidth="2.5" strokeDasharray="3 6" strokeLinecap="round" />}
        {tickIndices.map((tick) => <text key={tick} x={x(tick)} y={height - 8} fontSize="11" fill="var(--mu)"
          textAnchor={times.length === 1 ? "middle" : tick === 0 ? "start" : tick === times.length - 1 ? "end" : "middle"}>{tickLabel(times[tick])}</text>)}
      </g>
      {index !== null && <g>
        <line x1={x(index)} x2={x(index)} y1={top} y2={bottom} stroke="var(--tx)" strokeDasharray="3 4" />
        {inspected !== null && <circle cx={x(index)} cy={y(inspected)} r="5" fill="var(--or)" stroke="var(--card)" strokeWidth="2" />}
      </g>}
    </svg>
    {index !== null && <div className="chart-tooltip" role="status">
      <time dateTime={new Date(times[index]).toISOString()}>{timeLabel(times[index])} · PHT</time>
      <strong>{showValue(inspected)}</strong>
      <span>{index < values.length ? readingLabel : "Demo estimate"}{!captured && ` · ${rangeStatus(parameter, inspected)}`}</span>
    </div>}
    {!captured && <details className="chart-data">
      <summary>Data ({all.length})</summary>
      <div className="table-scroll"><table>
        <caption className="sr-only">{label}</caption>
        <thead><tr><th>Time (PHT)</th><th>Type</th><th>{p.n}{suffix && ` (${suffix.trim()})`}</th><th>Status</th></tr></thead>
        <tbody>{all.map((value, i) => <tr key={i}>
          <td>{timeLabel(times[i])}</td><td>{i < values.length ? readingLabel : "Demo estimate"}</td>
          <td>{showValue(value)}</td><td>{rangeStatus(parameter, value)}</td>
        </tr>)}</tbody>
      </table></div>
    </details>}
  </div>;
}
