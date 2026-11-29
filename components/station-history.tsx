"use client";

import { useState } from "react";
import Chart from "./chart";
import ReadingStatus from "./reading-status";
import { useStationHistory } from "./use-station-history";
import { PARAMETERS, PARAMETER_KEYS, type Parameter } from "../lib/mock-data";
import { formatCoordinates, mapPointLink } from "../lib/map-locations";
import { CAPTURE_UNITS, stationLabel, type GpsStatus, type HistoryEntry, type StationFilter } from "../lib/station-history";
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
  const [deleting, setDeleting] = useState<number | "all" | null>(null);
  const [deleteMessage, setDeleteMessage] = useState("");
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState(false);
  const { page, stations, failed, key, reload } = useStationHistory(station, cursors.at(-1));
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

  async function deleteSnapshots(entry: HistoryEntry, all = false) {
    const time = formatCaptureTime(entry.capturedAt);
    const confirmation = all ? `Permanently delete all saved snapshots through ${time} PHT?`
      : `Permanently delete the snapshot captured ${time} PHT?`;
    if (deleting !== null || !window.confirm(confirmation)) return;
    setDeleting(all ? "all" : entry.id);
    setDeleteMessage("");
    try {
      const response = await fetch(`/api/history?${all ? "through" : "id"}=${entry.id}`, { method: "DELETE" });
      if (!response.ok && response.status !== 404) throw new Error("Delete failed");
      if (entries.length === 1 && cursors.length > 0) setCursors((current) => current.slice(0, -1));
      reload();
      setDeleteMessage(all ? "Saved snapshots deleted." : "Snapshot deleted.");
    } catch {
      setDeleteMessage(all ? "Could not delete the saved snapshots. Try again." : "Could not delete the snapshot. Try again.");
    } finally {
      setDeleting(null);
    }
  }

  async function downloadExcel() {
    setDownloading(true);
    setDownloadError(false);
    try {
      const query = new URLSearchParams({ station: String(station) });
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
            <select id="history-station" value={station} disabled={deleting !== null} onChange={(event) => {
              const value = event.target.value;
              setStation(value === "all" || value === "unassigned" ? value : Number(value));
              setCursors([]);
              setDeleteMessage("");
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
        </div>
        <div className="history-export-actions">
          {collection?.lastPollAt && <p className="muted-note">Last checked {formatCaptureTime(collection.lastPollAt)} PHT</p>}
          <button className="btn history-download" type="button" disabled={downloading || deleting !== null}
            onClick={() => void downloadExcel()}>{downloading ? "Preparing Excel…" : "Download Excel"}</button>
        </div>
      </div>
      {downloadError && <p className="muted-note" role="status">Could not download the Excel file. Try again.</p>}
      {entries.length > 0 ? <>
        <section className="history-trend" aria-labelledby="history-trend">
          <h2 id="history-trend">{parameterName} over time</h2>
          <p className="muted-note">
            Captures on this page · PHT{mixedStations && " · Select a station to see its readings as a line"}
          </p>
          <Chart captured pointsOnly={mixedStations} parameter={parameter} values={points.map((entry) => entry.reading[parameter])}
            timestamps={points.map((entry) => entry.capturedAt)}
            revealKey={`${key}:${parameter}`} label={`${parameterName} over time`} />
        </section>
        {page?.canDelete && station === "all" && !cursors.length && <button className="snapshot-delete" type="button"
          disabled={deleting !== null} onClick={() => void deleteSnapshots(entries[0], true)}>
          {deleting === "all" ? "Deleting…" : "Delete all snapshots"}
        </button>}
        <div className="history-table-wrap" tabIndex={0} role="region" aria-label="Scrollable readings table">
          <table className="history-table">
            <caption>Sensor snapshots · timestamps in PHT</caption>
            <thead><tr>
              <th scope="col">Captured</th>{gpsTracking && <><th scope="col">Station</th><th scope="col">GPS</th></>}
              <th scope="col">DO (mg/L)</th><th scope="col">Temp (°C)</th><th scope="col">pH</th>
              <th scope="col">Turbidity ({CAPTURE_UNITS.tur.trim()})</th><th scope="col">TDS (EC, {CAPTURE_UNITS.tds.trim()})</th>
              {page?.canDelete && <th scope="col">Actions</th>}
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
              {page?.canDelete && <td>
                <button className="snapshot-delete" type="button" disabled={deleting !== null}
                  aria-label={`Delete snapshot captured ${formatCaptureTime(entry.capturedAt)} PHT`}
                  onClick={() => void deleteSnapshots(entry)}>{deleting === entry.id ? "Deleting…" : "Delete"}</button>
              </td>}
            </tr>)}</tbody>
          </table>
        </div>
        {gpsTracking && <p className="muted-note">GPS observation times come from the collector.</p>}
      </> : <p className="muted-note">{failed ? "History could not be loaded. Retrying…" : page ? "No readings have been saved for this selection yet." : "Loading saved readings…"}</p>}
      {deleteMessage && <p className="muted-note" role="status">{deleteMessage}</p>}
      {(entries.length > 0 || cursors.length > 0) && <div className="history-pagination" role="navigation" aria-label="Sensor snapshots pages">
        <button className="btn" disabled={!cursors.length || deleting !== null} onClick={() => setCursors(cursors.slice(0, -1))}>Previous</button>
        <span className="muted-note" role="status">Page {cursors.length + 1}</span>
        <button className="btn" disabled={page?.nextCursor == null || deleting !== null} onClick={() => {
          if (page?.nextCursor != null) setCursors([...cursors, page.nextCursor]);
        }}>Next</button>
      </div>}
    </section>
  </>;
}
