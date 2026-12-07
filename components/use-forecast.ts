"use client";

import { useEffect, useState } from "react";
import type { Forecast, ForecastHorizon } from "../lib/do-forecast.ts";

export const FORECAST_REFRESH_MS = 60_000;

export function useForecast(enabled = true, horizon: ForecastHorizon = 120) {
  const [result, setResult] = useState<Forecast | null>(null);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const endpoint = horizon === 120 ? "/api/prediction" : `/api/prediction?horizon=${horizon}`;
    const refresh = async () => {
      try {
        const response = await fetch(endpoint, { cache: "no-store", signal: controller.signal });
        if (!response.ok) throw new Error("Prediction unavailable");
        const next = await response.json() as Forecast;
        if (!controller.signal.aborted) setResult(next);
      } catch {
        if (!controller.signal.aborted) setResult({ ok: false, reason: "Forecast unavailable · retrying" });
      } finally {
        if (!controller.signal.aborted) timer = setTimeout(refresh, FORECAST_REFRESH_MS);
      }
    };
    void refresh();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [enabled, horizon]);
  return enabled ? result : { ok: false as const, reason: "Connect Firebase to enable live forecasts." };
}
