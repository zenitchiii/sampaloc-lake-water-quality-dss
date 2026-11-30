"use client";

import { useEffect, useState } from "react";
import { parameters } from "../../lib/landing-content";
import type { FirebaseReading, FirebaseResult } from "../../lib/firebase-reading";

const readingKeys: Record<string, keyof FirebaseReading> = {
  "Dissolved oxygen": "do",
  Temperature: "temp",
  pH: "ph",
  Turbidity: "tur",
  TDS: "tds",
};

export default function LiveRail() {
  const [result, setResult] = useState<FirebaseResult | null>(null);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;

    const refresh = async () => {
      let next: FirebaseResult = { status: "unavailable" };
      try {
        const response = await fetch("/api/firebase/reading", { cache: "no-store" });
        next = await response.json() as FirebaseResult;
      } catch {
        next = { status: "unavailable" };
      }
      if (cancelled) return;
      setResult(next);
      timer = setTimeout(refresh, 15000);
    };

    void refresh();
    return () => { cancelled = true; clearTimeout(timer); };
  }, []);

  const values: Partial<FirebaseReading> = result && "reading" in result ? result.reading : {};

  const tiles = (
    <>
      {parameters.map(({ parameter, unit }) => {
        const value = values[readingKeys[parameter]];
        return (
          <div className="tile" key={parameter}>
            <small>{parameter}</small>
            <b>{typeof value === "number" ? (unit === "—" ? String(value) : `${value} ${unit}`) : "Unavailable"}</b>
          </div>
        );
      })}
    </>
  );

  return (
    <div className="rail" role="region" aria-label="Latest stored sensor readings">
      <div className="track">
        <div>{tiles}</div>
        <div aria-hidden="true">{tiles}</div>
      </div>
    </div>
  );
}
