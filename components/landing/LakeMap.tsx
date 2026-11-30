"use client";

import dynamic from "next/dynamic";

const Map = dynamic(() => import("../openfree-map"), {
  ssr: false,
  loading: () => <p>Loading map…</p>,
});

export default function LakeMap() {
  return (
    <div className="landing-map-card" role="region" aria-label="Map of Sampaloc Lake">
      <Map coordinates={null} label="Sampaloc Lake" initialZoom={14.8} />
    </div>
  );
}
