"use client";

import { useEffect, useRef, useState } from "react";
import { PARAMETERS, dateInput, nearestPoint, type Parameter } from "../lib/mock-data";
import { CAPTURE_UNITS } from "../lib/station-history";
import { formatCaptureClock, formatCaptureTime, formatShortTime as formatTime } from "../lib/pht-time";

const axisNumber = new Intl.NumberFormat("en-PH", { maximumFractionDigits: 3 });
const DEFAULT_MAX_GAP_MS = 10 * 60_000;

export default function InteractiveChart({
  parameter = "do", values, timestamps, label, revealKey = parameter, pointsOnly = false, maxGapMs = DEFAULT_MAX_GAP_MS,
}: {
  parameter?: Parameter; values: (number | null)[]; timestamps: number[]; label: string;
  revealKey?: string; pointsOnly?: boolean; maxGapMs?: number;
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
    <strong>{`No captured ${p.n} values`}</strong>
    <p>Select another parameter or browse older captures.</p>
  </div>;

  const valid = values.filter((value): value is number => value !== null);
  const min = Math.min(...valid), max = Math.max(...valid);
  const padding = (max - min) * .12 || Math.max(Math.abs(min) * .05, .01);
  const low = min >= 0 ? Math.max(0, min - padding) : min - padding;
  const high = max + padding;
  const left = 56, right = width - 12, top = 16, bottom = height - 32;
  const start = timestamps[0], end = timestamps[timestamps.length - 1];
  const x = (index: number) => left + (end === start ? .5 : (timestamps[index] - start) / (end - start)) * (right - left);
  const y = (value: number) => bottom - (value - low) / (high - low || 1) * (bottom - top);
  const bandTop = Math.max(top, y(p.hi)), bandBottom = Math.min(bottom, y(p.lo));
  const solidParts: string[] = [];
  const bridgeParts: string[] = [];
  if (!pointsOnly) {
    let prevIdx: number | null = null;
    for (let i = 0; i < values.length; i++) {
      const value = values[i];
      if (value === null) continue;
      if (prevIdx !== null) {
        const prevVal = values[prevIdx]!;
        const isContinuous = prevIdx === i - 1 && Math.abs(timestamps[i] - timestamps[prevIdx]) <= maxGapMs;
        const segment = `M${x(prevIdx)},${y(prevVal)} L${x(i)},${y(value)}`;
        if (isContinuous) solidParts.push(segment);
        else bridgeParts.push(segment);
      }
      prevIdx = i;
    }
  }
  const solidLine = solidParts.join(" ");
  const bridgeLine = bridgeParts.join(" ");
  const index = active === null ? null : Math.min(active, values.length - 1);
  const inspected = index === null ? null : values[index];
  const tickIndices = [...new Set([0, Math.floor((timestamps.length - 1) / 2), timestamps.length - 1])];
  const tickLabel = dateInput(start) === dateInput(end) ? formatCaptureClock : formatTime;
  const suffix = CAPTURE_UNITS[parameter];
  const showValue = (value: number | null) => value === null ? "Unavailable" : value + suffix;

  return <div className="interactive-chart">
    <div className="chart-legend">
      <span><i className={pointsOnly ? "legend-point" : "legend-line"} />Captured reading{suffix ? ` (${suffix.trim()})` : ""}</span>
      {bridgeLine && <span><i className="legend-line legend-gap" />Gap / unavailable</span>}
      <span><i className="legend-band" />Normal range</span>
    </div>
    <svg ref={ref} className="cv" viewBox={`0 0 ${width} ${height}`} role="img" tabIndex={0}
      aria-label={`${label}. Hover or tap for values. Use left and right arrows to inspect readings.`}
      onPointerMove={(event) => {
        const rect = event.currentTarget.getBoundingClientRect();
        const fraction = Math.max(0, Math.min(1, (event.clientX - rect.left - left) / (right - left)));
        setActive(nearestPoint(timestamps, start + fraction * (end - start)));
      }}
      onPointerLeave={() => setActive(null)} onBlur={() => setActive(null)}
      onKeyDown={(event) => {
        if (!["ArrowLeft", "ArrowRight", "Home", "End", "Escape"].includes(event.key)) return;
        event.preventDefault();
        if (event.key === "Escape") setActive(null);
        else if (event.key === "Home") setActive(0);
        else if (event.key === "End") setActive(values.length - 1);
        else setActive(Math.max(0, Math.min(values.length - 1, (index ?? 0) + (event.key === "ArrowRight" ? 1 : -1))));
      }}>
      <g key={`plot-${revealKey}`} className="chart-plot">
        {bandBottom > bandTop && <rect className="chart-normal-band" x={left} y={bandTop} width={right - left} height={bandBottom - bandTop} />}
        {Array.from({ length: 5 }, (_, tick) => low + (high - low) * tick / 4).map((value) => <g key={value}>
          <line x1={left} x2={right} y1={y(value)} y2={y(value)} stroke="var(--ln)" />
          <text x="2" y={y(value) + 4} fill="var(--mu)" fontSize="11">{axisNumber.format(value)}</text>
        </g>)}
        {bridgeLine && <path d={bridgeLine} fill="none" stroke="var(--or)" strokeOpacity="0.45" strokeWidth="2" strokeDasharray="5 5" strokeLinecap="round" />}
        {solidLine && <path d={solidLine} fill="none" stroke="var(--or)" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />}
        {values.map((value, i) => value !== null && (
          <circle key={i} cx={x(i)} cy={y(value)} r={pointsOnly ? 4 : 3.5} fill="var(--or)" stroke="var(--card)" strokeWidth="1.5" />
        ))}
        {tickIndices.map((tick) => <text key={tick} x={x(tick)} y={height - 8} fontSize="11" fill="var(--mu)"
          textAnchor={timestamps.length === 1 ? "middle" : tick === 0 ? "start" : tick === timestamps.length - 1 ? "end" : "middle"}>{tickLabel(timestamps[tick])}</text>)}
      </g>
      {index !== null && <g>
        <line x1={x(index)} x2={x(index)} y1={top} y2={bottom} stroke="var(--tx)" strokeDasharray="3 4" />
        {inspected !== null && <circle cx={x(index)} cy={y(inspected)} r="5" fill="var(--or)" stroke="var(--card)" strokeWidth="2" />}
      </g>}
    </svg>
    {index !== null && <div className="chart-tooltip" role="status">
      <time dateTime={new Date(timestamps[index]).toISOString()}>{formatCaptureTime(timestamps[index])} · PHT</time>
      <strong>{showValue(inspected)}</strong>
      <span>Captured reading</span>
    </div>}
  </div>;
}
