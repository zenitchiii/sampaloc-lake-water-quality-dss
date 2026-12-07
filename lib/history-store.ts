import type { Coordinates, FirebaseReading } from "./firebase-reading.ts";
import { PARAMETER_KEYS, type Parameter } from "./mock-data.ts";
import type { HistoryEntry, HistoryPage, HistoryRange, StationFilter, StationOverview } from "./station-history.ts";

export type ParameterStats = {
  avg: number | null;
  min: number | null;
  max: number | null;
  count: number;
};

export type DailySummaryRow = {
  day: string;
  snapshots: number;
  avg: Record<Parameter, number | null>;
};

export type PeriodSummary = {
  totalSnapshots: number;
  daysRecorded: number;
  parameters: Record<Parameter, ParameterStats>;
  daily: DailySummaryRow[];
};

export type ForecastLogEntry = {
  createdAt: number;
  targetTime: number;
  forecast: number;
  persistence: number;
  modelVersion: string;
  horizonMinutes?: number;
};

export interface HistoryStore {
  capture(reading: FirebaseReading, coordinates: Coordinates | null, now: number): Promise<void>;
  overview(now: number, includeLocations?: boolean): Promise<StationOverview>;
  history(
    filter: StationFilter,
    before: number | null,
    now: number,
    includeLocations?: boolean,
    range?: HistoryRange,
  ): Promise<HistoryPage>;
  periodSummary(filter: StationFilter, range?: HistoryRange): Promise<PeriodSummary>;
  readingsForExport(
    filter: StationFilter,
    includeLocations: boolean,
    range?: HistoryRange,
  ): AsyncIterableIterator<HistoryEntry>;
  recentReadings(since: number, now: number): Promise<{ t: number; reading: FirebaseReading }[]>;
  logForecast(entry: ForecastLogEntry): Promise<void>;
  logForecastIfAbsent(entry: ForecastLogEntry): Promise<boolean>;
  forecastLog(): Promise<ForecastLogEntry[]>;
}

const PHT_OFFSET_MS = 8 * 3600_000;

export function phtDayString(timestamp: number): string {
  return new Date(timestamp + PHT_OFFSET_MS).toISOString().slice(0, 10);
}

type Acc = { sum: number; count: number; min: number | null; max: number | null };

function emptyAcc(): Record<Parameter, Acc> {
  return {
    do: { sum: 0, count: 0, min: null, max: null },
    temp: { sum: 0, count: 0, min: null, max: null },
    ph: { sum: 0, count: 0, min: null, max: null },
    tur: { sum: 0, count: 0, min: null, max: null },
    tds: { sum: 0, count: 0, min: null, max: null },
  };
}

function addReading(acc: Record<Parameter, Acc>, reading: FirebaseReading) {
  for (const key of PARAMETER_KEYS) {
    const value = reading[key];
    if (value === null || !Number.isFinite(value)) continue;
    const target = acc[key];
    target.sum += value;
    target.count += 1;
    target.min = target.min === null ? value : Math.min(target.min, value);
    target.max = target.max === null ? value : Math.max(target.max, value);
  }
}

export function summarizeEntries(entries: Iterable<{ capturedAt: number; reading: FirebaseReading }>): PeriodSummary {
  const overall = emptyAcc();
  const byDay = new Map<string, { snapshots: number; acc: Record<Parameter, Acc> }>();
  let totalSnapshots = 0;

  for (const entry of entries) {
    totalSnapshots += 1;
    addReading(overall, entry.reading);
    const day = phtDayString(entry.capturedAt);
    let bucket = byDay.get(day);
    if (!bucket) {
      bucket = { snapshots: 0, acc: emptyAcc() };
      byDay.set(day, bucket);
    }
    bucket.snapshots += 1;
    addReading(bucket.acc, entry.reading);
  }

  const parameters = {} as Record<Parameter, ParameterStats>;
  for (const key of PARAMETER_KEYS) {
    const a = overall[key];
    parameters[key] = {
      avg: a.count > 0 ? a.sum / a.count : null,
      min: a.min,
      max: a.max,
      count: a.count,
    };
  }

  const daily: DailySummaryRow[] = [...byDay.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([day, bucket]) => {
      const avg = {} as Record<Parameter, number | null>;
      for (const key of PARAMETER_KEYS) {
        const a = bucket.acc[key];
        avg[key] = a.count > 0 ? a.sum / a.count : null;
      }
      return { day, snapshots: bucket.snapshots, avg };
    });

  return {
    totalSnapshots,
    daysRecorded: daily.length,
    parameters,
    daily,
  };
}
