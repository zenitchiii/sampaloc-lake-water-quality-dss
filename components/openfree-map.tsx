"use client";

import { useEffect, useRef, useState } from "react";
import type { Map as MapLibreMap, Marker } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import "../app/openfree-map.css";
import type { Coordinates } from "../lib/firebase-reading";
import { LAKE_TEST_LOCATION, openStreetMapLink } from "../lib/map-locations";

type MapView = { map: MapLibreMap; marker: Marker };
const lakeCenter: [number, number] = [LAKE_TEST_LOCATION.longitude, LAKE_TEST_LOCATION.latitude];

export default function OpenFreeMap({ coordinates, label, initialZoom = 16 }: {
  coordinates: Coordinates | null; label: string; initialZoom?: number;
}) {
  const container = useRef<HTMLDivElement>(null);
  const view = useRef<MapView | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "unavailable">("loading");

  useEffect(() => {
    const element = container.current;
    if (!element) return;
    let stopped = false;
    let loaded = false;
    let map: MapLibreMap | undefined;

    void import("maplibre-gl").then((lib) => {
      if (stopped) return;
      lib.setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).toString());
      map = new lib.Map({
        container: element,
        style: "https://tiles.openfreemap.org/styles/liberty",
        center: lakeCenter,
        zoom: initialZoom,
        pitch: 60,
        bearing: -20,
        maxPitch: 75,
        cooperativeGestures: true,
      });
      map.addControl(new lib.NavigationControl({ visualizePitch: true }));
      const marker = new lib.Marker({ color: "#d95b19" }).setPopup(new lib.Popup({ offset: 20 }));
      view.current = { map, marker };

      map.once("load", () => {
        loaded = true;
        if (!stopped) setStatus("ready");
      });
      map.on("error", () => {
        if (!stopped && !loaded) setStatus("unavailable");
      });
    }).catch(() => {
      if (!stopped) setStatus("unavailable");
    });

    return () => {
      stopped = true;
      view.current?.marker.remove();
      map?.remove();
      view.current = null;
    };
  }, [initialZoom]);

  const latitude = coordinates?.latitude;
  const longitude = coordinates?.longitude;
  useEffect(() => {
    const current = view.current;
    if (status !== "ready" || !current) return;
    if (latitude === undefined || longitude === undefined) {
      current.marker.remove();
      current.map.jumpTo({ center: lakeCenter });
      return;
    }
    current.marker.getElement().setAttribute("aria-label", label);
    current.marker.getPopup()?.setText(label);
    current.marker.setLngLat([longitude, latitude]).addTo(current.map);
    current.map.jumpTo({ center: [longitude, latitude] });
  }, [latitude, longitude, label, status]);

  return <div className="station-map-view">
    <div ref={container} className="station-map-canvas" role="region" aria-label="Interactive 3D map of Sampaloc Lake" aria-busy={status === "loading"} />
    {status === "loading" && <p className="station-map-message" role="status">Loading map…</p>}
    {status === "unavailable" && <p className="station-map-message" role="status">
      3D map unavailable. <a href={openStreetMapLink(coordinates ?? LAKE_TEST_LOCATION)} target="_blank" rel="noreferrer">Open in OpenStreetMap ↗</a>
    </p>}
  </div>;
}
