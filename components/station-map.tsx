"use client";

import { useState } from "react";
import OpenFreeMap from "./openfree-map";
import { DEPLOYMENT_LOCATION, formatCoordinates, LAKE_TEST_LOCATION, type MapPreview } from "../lib/map-locations";
import { formatShortTime as formatTime } from "../lib/pht-time";
import { stationLabel, type StationOverview } from "../lib/station-history";

export default function StationMap({ gpsTracking, preview, overview, failed }: {
  gpsTracking: boolean; preview: MapPreview; overview: StationOverview | null; failed: boolean;
}) {
  const [location, setLocation] = useState(preview?.kind ?? "device");
  if (!gpsTracking) return <section className="card station-map" aria-label="Sampaloc Lake map">
    <div className="station-map-header"><h2>Sampaloc Lake</h2></div>
    <p className="muted-note station-map-status">Deployment site</p>
    <OpenFreeMap coordinates={DEPLOYMENT_LOCATION} label="Sampaloc Lake deployment site" />
    <p className="station-map-coordinates">{formatCoordinates(DEPLOYMENT_LOCATION)}</p>
  </section>;

  const collection = overview?.collection;
  const station = overview?.stations.find((item) => String(item.id) === location);
  const point = preview?.kind === "point" ? preview.coordinates : null;
  const liveCoordinates = location === "device" ? collection?.coordinates ?? null : null;
  const usingDeploymentPin = location === "device" && !liveCoordinates;
  const coordinates = location === "test" ? LAKE_TEST_LOCATION
    : location === "point" ? point
    : location === "device" ? (liveCoordinates ?? DEPLOYMENT_LOCATION) : station;
  let label = usingDeploymentPin ? "Sampaloc Lake deployment site" : "Device GPS";
  let detail = usingDeploymentPin ? "Deployment site pin · waiting for live GPS" : "Checking GPS…";

  if (location === "test") {
    label = "Sampaloc Lake test location";
    detail = "Map test only";
  } else if (location === "point") {
    label = "Reading location";
    detail = "Coordinates from History";
  } else if (station) {
    label = stationLabel(station.id);
    detail = "Station group center";
  } else if (failed || collection?.status === "interrupted") {
    detail = liveCoordinates ? "Location feed interrupted · last known coordinates" : "Deployment site pin · location feed interrupted";
  } else if (collection) {
    if (!liveCoordinates) detail = "Deployment site pin · waiting for live GPS";
    else if (collection.stationId !== null) detail = `Assigned to ${stationLabel(collection.stationId)}`;
    else if (collection.gpsStatus === "missing") detail = "GPS missing · last known coordinates";
    else if (collection.gpsStatus === "unverified") detail = "GPS unverified";
    else detail = "Waiting for a stable location";
  }

  return <section className="card station-map" aria-label="OpenFreeMap location">
    <div className="station-map-header">
      <h2>Station map</h2>
      <div>
        <label htmlFor="map-location">Location</label>
        <select id="map-location" value={location} onChange={(event) => setLocation(event.target.value)}>
          <option value="device">Device GPS</option>
          {point && <option value="point">Reading location</option>}
          {overview?.stations.map((item) => <option value={String(item.id)} key={item.id}>{stationLabel(item.id)}</option>)}
          <option value="test">Sampaloc Lake test location</option>
        </select>
      </div>
    </div>
    <p className="muted-note station-map-status" role="status">{detail}</p>
    <OpenFreeMap coordinates={coordinates ?? null} label={label} />
    {coordinates ? <>
      <p className="station-map-coordinates">{formatCoordinates(coordinates)}</p>
      {location === "device" && liveCoordinates && collection?.gpsObservedAt != null && <p className="muted-note">First seen {formatTime(collection.gpsObservedAt)} PHT</p>}
    </> : <div className="station-map-actions">
      <a className="btn" href="/dashboard?map=test">Use test location</a>
    </div>}
  </section>;
}
