"use client";

import { useState } from "react";
import InteractiveChart from "./interactive-chart";
import ReadingStatus from "./reading-status";
import { useStationHistory } from "./use-station-history";
import { PARAMETERS, PARAMETER_KEYS, dateBounds, dateInput, type Parameter } from "../lib/mock-data";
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
  const parameterName = parameter === "tds" ? "TDS (EC)" : PARAMETERS[parameter].n;
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState(false);
  const [dateFilter, setDateFilter] = useState<"all" | "today" | "pick">("today");
  const today = dateInput(Date.now());
  const [pickedDate, setPickedDate] = useState(today);
  const bounds = dateFilter === "all" ? null : dateBounds(dateFilter === "today" ? today : pickedDate, dateFilter === "today" ? today : pickedDate);
  const range = bounds ? { from: bounds[0], to: bounds[1] } : undefined;
  const { page, stations, failed, key } = useStationHistory(station, cursors.at(-1), !(dateFilter === "pick" && !bounds), range);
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
      const response = await fetch(`/api/history/export?${query}`, { cache: "no-store" });
      if (!response.ok) throw new Error("Export failed");
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = "sampaloc-lake-readings.xlsx";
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
              {PARAMETER_KEYS.map((key) => <option key={key} value={key}>{key === "tds" ? "TDS (EC)" : PARAMETERS[key].n}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="history-date">Date</label>
            <select id="history-date" value={dateFilter} onChange={(event) => { setDateFilter(event.target.value as "all" | "today" | "pick"); setCursors([]); }}>
              <option value="all">All dates</option>
              <option value="today">Today</option>
              <option value="pick">Pick date</option>
            </select>
            {dateFilter === "pick" && <input type="date" aria-label="Pick date" value={pickedDate} max={today}
              onChange={(event) => { setPickedDate(event.target.value); setCursors([]); }} />}
          </div>
        </div>
        <div className="history-export-actions">
          {collection?.lastPollAt && <p className="muted-note">Last checked {formatCaptureTime(collection.lastPollAt)} PHT</p>}
          <button className="btn history-download" type="button" disabled={downloading}
            onClick={() => void downloadExcel()}>{downloading ? "Preparing Excel…" : "Download Excel"}</button>
        </div>
      </div>
      {dateFilter === "pick" && !bounds && <p className="muted-note" role="status">Choose a valid date.</p>}
      {downloadError && <p className="muted-note" role="status">Could not download the Excel file. Try again.</p>}
      {entries.length > 0 ? <>
        <section className="history-trend" aria-labelledby="history-trend">
          <h2 id="history-trend">{parameterName} over time</h2>
          <p className="muted-note">
            Captures on this page · PHT{mixedStations && " · Select a station to see its readings as a line"}
          </p>
          <InteractiveChart pointsOnly={mixedStations} parameter={parameter} values={points.map((entry) => entry.reading[parameter])}
            timestamps={points.map((entry) => entry.capturedAt)}
            revealKey={`${key}:${parameter}`} label={`${parameterName} over time`} />
        </section>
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
