"use client";

import { useEffect, useState } from "react";
import { COLLECTION_INTERVAL_MS, type HistoryRange, type HistoryResponse, type StationFilter } from "../lib/station-history";

export function useStationHistory(
  station: StationFilter,
  before?: number,
  enabled = true,
  range?: HistoryRange,
  includeSummary = false,
) {
  const [result, setResult] = useState<{ key: string; page: HistoryResponse } | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [refreshCount, setRefreshCount] = useState(0);
  const key = `${station}:${before ?? ""}:${range ? `${range.from}-${range.to}` : ""}:${includeSummary ? "1" : "0"}`;

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const params = new URLSearchParams({ station: String(station) });
    if (before !== undefined) params.set("before", String(before));
    if (range) { params.set("from", String(range.from)); params.set("to", String(range.to)); }
    if (includeSummary) params.set("includeSummary", "1");

    let timer: ReturnType<typeof setTimeout>;
    const refresh = async () => {
      try {
        const response = await fetch(`/api/history?${params}`, { cache: "no-store", signal: controller.signal });
        if (!response.ok) throw new Error("History unavailable");
        const page: HistoryResponse = await response.json();
        if (!controller.signal.aborted) {
          setResult({ key, page });
          setFailure(null);
        }
      } catch {
        if (!controller.signal.aborted) setFailure(key);
      } finally {
        if (!controller.signal.aborted) timer = setTimeout(refresh, COLLECTION_INTERVAL_MS);
      }
    };
    void refresh();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [station, before, key, enabled, refreshCount]);

  return {
    page: enabled && result?.key === key ? result.page : null,
    stations: enabled ? result?.page.stations ?? [] : [],
    failed: enabled && failure === key,
    reload: () => setRefreshCount((count) => count + 1),
    key,
  };
}
