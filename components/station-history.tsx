"use client";

import { useState } from "react";
import InteractiveChart from "./interactive-chart";
import ReadingStatus from "./reading-status";
import { useStationHistory } from "./use-station-history";
import { PARAMETERS, PARAMETER_KEYS, dateBounds, dateInput, formatMonthLabel, monthBounds, monthInput, parameterLabel, type Parameter } from "../lib/mock-data";
import { formatCoordinates, mapPointLink } from "../lib/map-locations";
import { CAPTURE_UNITS, stationLabel, type GpsStatus, type StationFilter } from "../lib/station-history";
import { formatCaptureTime } from "../lib/pht-time";

const gpsLabel: Record<GpsStatus, string> = {
  missing: "GPS missing",
  unverified: "GPS unverified",
  settling: "Waiting for a stable location",
  assigned: "Assigned",
};

export default function StationHistory({ gpsTracking }: { gpsTracking: boolean }) {
  const [station, setStation] = useState<StationFilter>("all");
  const [cursors, setCursors] = useState<number[]>([]);
  const [parameter, setParameter] = useState<Parameter>("do");
  const parameterName = parameterLabel(parameter);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState(false);
  const [dateFilter, setDateFilter] = useState<"all" | "today" | "month">("today");
  const today = dateInput(Date.now());
  const currentMonth = monthInput(Date.now());
  const [pickedMonth, setPickedMonth] = useState(currentMonth);
  const bounds =
    dateFilter === "all"
      ? null
      : dateFilter === "month"
        ? monthBounds(pickedMonth)
        : dateBounds(today, today);
  const range = bounds ? { from: bounds[0], to: bounds[1] } : undefined;
  const invalidPeriod = dateFilter === "month" && !bounds;
  const periodParam =
    dateFilter === "today" ? today : dateFilter === "month" ? pickedMonth : null;
  const periodTitle =
    dateFilter === "month"
      ? formatMonthLabel(pickedMonth)
      : dateFilter === "today"
        ? "Today"
        : "All dates";
  const { page, stations, failed, key } = useStationHistory(
    station,
    cursors.at(-1),
    !invalidPeriod,
    range,
    cursors.length === 0,
  );
  const periodSummary = page?.periodSummary;
  const entries = page?.entries ?? [];
  const points = [...entries].reverse();
  const mixedStations = gpsTracking && new Set(points.map((entry) => entry.stationId)).size > 1;
  const collection = page?.collection;
  let status = "Checking collector";
  if (collection) {
    if (collection.status === "waiting") status = "Waiting for Firebase readings";
    else if (collection.status === "interrupted") status = "Collection interrupted";
    else if (!gpsTracking) status = "Collecting readings";
    else if (collection.stationId !== null) status = `Collecting · ${stationLabel(collection.stationId)}`;
    else if (collection.gpsStatus) status = `Collecting · ${gpsLabel[collection.gpsStatus]}`;
  }

  async function downloadExcel() {
    setDownloading(true);
    setDownloadError(false);
    try {
      const query = new URLSearchParams({ station: String(station) });
      if (range) { query.set("from", String(range.from)); query.set("to", String(range.to)); }
      if (periodParam) query.set("period", periodParam);
      const response = await fetch(`/api/history/export?${query}`, { cache: "no-store" });
      if (!response.ok) throw new Error("Export failed");
      const disposition = response.headers.get("Content-Disposition") ?? "";
      const filenameMatch = /filename="([^"]+)"/.exec(disposition);
      const filename = filenameMatch?.[1] ?? (periodParam ? `sampaloc-lake-${periodParam}.xlsx` : "sampaloc-lake-readings.xlsx");
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setDownloadError(true);
    } finally {
      setDownloading(false);
    }
  }

  return <>
    <div className="page-intro">
      <div><h1>History</h1><p>{gpsTracking ? "Readings grouped automatically by GPS location" : "Saved water-quality readings"}</p></div>
      <span className="snapshot-time" role="status">{failed ? "History connection interrupted" : status}</span>
    </div>
    <section className="card station-history" aria-label="Saved readings">
      <div className="history-toolbar">
        <div className="history-filters">
          {gpsTracking && <div>
            <label htmlFor="history-station">Station</label>
            <select id="history-station" value={station} onChange={(event) => {
              const value = event.target.value;
              setStation(value === "all" || value === "unassigned" ? value : Number(value));
              setCursors([]);
            }}>
              <option value="all">All readings</option>
              <option value="unassigned">Unassigned</option>
              {stations.map((item) => <option key={item.id} value={item.id}>{stationLabel(item.id)}</option>)}
            </select>
          </div>}
          <div>
            <label htmlFor="history-parameter">Graph parameter</label>
            <select id="history-parameter" value={parameter} onChange={(event) => setParameter(event.target.value as Parameter)}>
              {PARAMETER_KEYS.map((key) => <option key={key} value={key}>{parameterLabel(key)}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="history-date">Date</label>
            <select id="history-date" value={dateFilter} onChange={(event) => { setDateFilter(event.target.value as "all" | "today" | "month"); setCursors([]); }}>
              <option value="all">All dates</option>
              <option value="today">Today</option>
              <option value="month">Month</option>
            </select>
            {dateFilter === "month" && <input type="month" aria-label="Month" value={pickedMonth} max={currentMonth}
              onChange={(event) => { setPickedMonth(event.target.value); setCursors([]); }} />}
          </div>
        </div>
        <div className="history-export-actions">
          {collection?.lastPollAt && <p className="muted-note">Last checked {formatCaptureTime(collection.lastPollAt)} PHT</p>}
          <button className="btn history-download" type="button" disabled={downloading}
            onClick={() => void downloadExcel()}>{downloading ? "Preparing Excel…" : "Download Excel"}</button>
        </div>
      </div>
      {invalidPeriod && <p className="muted-note" role="status">Choose a valid month.</p>}
      {downloadError && <p className="muted-note" role="status">Could not download the Excel file. Try again.</p>}
      {periodSummary && periodSummary.totalSnapshots > 0 && (
        <section className="history-summary" aria-label={`${periodTitle} summary`}>
          <div className="history-summary-head">
            <span className="lbl">Period averages · {periodTitle}</span>
            <span className="muted-note">
              {periodSummary.totalSnapshots.toLocaleString()} readings · {periodSummary.daysRecorded}{" "}
              {periodSummary.daysRecorded === 1 ? "day" : "days"}
            </span>
          </div>
          <div className="history-summary-grid">
            {PARAMETER_KEYS.map((param) => {
              const stat = periodSummary.parameters[param];
              const digits = PARAMETERS[param].d;
              const unitText = CAPTURE_UNITS[param];
              return (
                <div className="history-summary-card" key={param}>
                  <span className="lbl">{parameterLabel(param)}</span>
                  <div className="history-summary-val">
                    <strong>{stat.avg !== null ? `${stat.avg.toFixed(digits)}${unitText}` : "Unavailable"}</strong>
                    <ReadingStatus parameter={param} value={stat.avg} />
                  </div>
                  <small className="muted-note">
                    {stat.min !== null && stat.max !== null
                      ? `Min ${stat.min.toFixed(digits)} · Max ${stat.max.toFixed(digits)}`
                      : "No valid samples"}
                  </small>
                </div>
              );
            })}
          </div>
        </section>
      )}
      {entries.length > 0 ? <>
        {(() => {
          const useDaily = dateFilter === "month" && periodSummary && periodSummary.daily.length > 0;
          const chartValues = useDaily
            ? periodSummary.daily.map((d) => d.avg[parameter])
            : points.map((entry) => entry.reading[parameter]);
          const chartTimestamps = useDaily
            ? periodSummary.daily.map((d) => Date.parse(`${d.day}T12:00:00+08:00`))
            : points.map((entry) => entry.capturedAt);
          return (
            <section className="history-trend" aria-labelledby="history-trend">
              <h2 id="history-trend">{parameterName} over time</h2>
              <p className="muted-note">
                {useDaily
                  ? `Daily averages for ${periodTitle} · PHT`
                  : <>Captures on this page · PHT{mixedStations && " · Select a station to see its readings as a line"}</>}
              </p>
              <InteractiveChart pointsOnly={!useDaily && mixedStations} parameter={parameter} values={chartValues}
                timestamps={chartTimestamps}
                maxGapMs={useDaily ? 36 * 3600_000 : undefined}
                revealKey={`${key}:${parameter}:${useDaily ? "daily" : "page"}`} label={`${parameterName} over time`} />
            </section>
          );
        })()}
        <div className="history-table-wrap" tabIndex={0} role="region" aria-label="Scrollable readings table">
          <table className="history-table">
            <caption>Sensor snapshots · timestamps in PHT</caption>
            <thead><tr>
              <th scope="col">Captured</th>{gpsTracking && <><th scope="col">Station</th><th scope="col">GPS</th></>}
              <th scope="col">DO (mg/L)</th><th scope="col">Temp (°C)</th><th scope="col">pH</th>
              <th scope="col">Turbidity ({CAPTURE_UNITS.tur.trim()})</th><th scope="col">TDS (EC, {CAPTURE_UNITS.tds.trim()})</th>
            </tr></thead>
            <tbody>{entries.map((entry) => <tr key={entry.id}>
              <td><time dateTime={new Date(entry.capturedAt).toISOString()}>{formatCaptureTime(entry.capturedAt)}</time></td>
              {gpsTracking && <><td>{stationLabel(entry.stationId)}{entry.stationId === null && <small>{gpsLabel[entry.gpsStatus]}</small>}</td>
              <td>{entry.coordinates ? <>
                <a href={mapPointLink(entry.coordinates)}
                  aria-label={`Show ${formatCoordinates(entry.coordinates)} on the station map`}>{formatCoordinates(entry.coordinates)}</a>
                {entry.gpsObservedAt !== null && <small>First seen {formatCaptureTime(entry.gpsObservedAt)}</small>}
              </> : "Unavailable"}</td></>}
              {PARAMETER_KEYS.map((key) => <td key={key}>
                <span className="snapshot-value">
                  {entry.reading[key] ?? "Unavailable"}
                  <ReadingStatus parameter={key} value={entry.reading[key]} />
                </span>
              </td>)}
            </tr>)}</tbody>
          </table>
        </div>
        {gpsTracking && <p className="muted-note">GPS observation times come from the collector.</p>}
      </> : <p className="muted-note">{failed ? "History could not be loaded. Retrying…" : page ? "No readings have been saved for this selection yet." : "Loading saved readings…"}</p>}
      {(entries.length > 0 || cursors.length > 0) && <div className="history-pagination" role="navigation" aria-label="Sensor snapshots pages">
        <button className="btn" disabled={!cursors.length} onClick={() => setCursors(cursors.slice(0, -1))}>Previous</button>
        <span className="muted-note" role="status">Page {cursors.length + 1}</span>
        <button className="btn" disabled={page?.nextCursor == null} onClick={() => {
          if (page?.nextCursor != null) setCursors([...cursors, page.nextCursor]);
        }}>Next</button>
      </div>}
    </section>
  </>;
}
