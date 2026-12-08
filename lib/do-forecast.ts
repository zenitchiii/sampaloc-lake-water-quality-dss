import multiModels from "./models/do-models-v1.json" with { type: "json" };
import { PHT_OFFSET_MS } from "./pht-time.ts";

export const FORECAST_HORIZONS = [30, 60, 120, 180] as const;
export type ForecastHorizon = (typeof FORECAST_HORIZONS)[number];

export const HORIZON_LABELS: Record<ForecastHorizon, string> = {
  30: "30 min",
  60: "1 hr",
  120: "2 hr",
  180: "3 hr",
};

type ForecastModelArtifact = {
  version: string;
  horizonMinutes: number;
  validHours: number[];
  features: string[];
  mean: number[];
  scale: number[];
  coef: number[];
  intercept: number;
  trainedOn: {
    days: number;
    pairs: number;
    through: string | null;
    lodoRMSE: number;
    persistenceRMSE: number;
    beatsPersistenceDays: string;
  };
  baseline: string;
  note: string;
};

const MODELS: Record<ForecastHorizon, ForecastModelArtifact> = {
  30: multiModels["30"],
  60: multiModels["60"],
  120: multiModels["120"],
  180: multiModels["180"],
};

export function parseForecastHorizon(raw: string | null | undefined): ForecastHorizon | null {
  if (raw === null || raw === undefined || raw === "") return 120;
  const n = Number(raw);
  return FORECAST_HORIZONS.includes(n as ForecastHorizon) ? (n as ForecastHorizon) : null;
}

export function getForecastModel(horizon: ForecastHorizon = 120): ForecastModelArtifact {
  return MODELS[horizon] ?? MODELS[120];
}

function splitHour(h: number): [number, string] {
  const hrs = Math.floor(h);
  const mins = String(Math.round((h - hrs) * 60)).padStart(2, "0");
  return [hrs, mins];
}

export function formatValidWindow(validHours: number[]): string {
  const fmt = (h: number) => {
    const [hrs, mins] = splitHour(h);
    const period = hrs >= 12 ? "PM" : "AM";
    const h12 = hrs % 12 === 0 ? 12 : hrs % 12;
    return `${h12}:${mins} ${period}`;
  };
  return `${fmt(validHours[0])}–${fmt(validHours[1])} PHT`;
}

export type Sample = { t: number; pH: number; DO: number; TDS: number; NTU: number; Temp: number };
export type Forecast =
  | { ok: true; forecast: number; persistence: number; targetTime: number; version: string; horizonMinutes: ForecastHorizon }
  | { ok: false; reason: string };

const MIN = 60_000;
const WINDOW = 21; // buckets needed: DO_sm(t) and DO_sm(t-15) need minutes t-19..t
const FFILL = 10; // max minutes a reading is carried forward (must equal FFILL_MIN in scripts/train-do-models.ts)
const MAX_POLL_AGE = 3 * MIN;

const manilaHour = (ms: number) => {
  const d = new Date(ms + PHT_OFFSET_MS); // Asia/Manila = UTC+8, no DST
  return d.getUTCHours() + d.getUTCMinutes() / 60;
};

type Row = [number, number, number, number, number]; // pH DO TDS NTU Temp

function buckets(samples: Sample[], end: number): (Row | null)[] {
  const n = WINDOW + FFILL;
  const start = end - (n - 1) * MIN;
  const sum = Array.from({ length: n }, () => [0, 0, 0, 0, 0, 0]);
  for (const s of samples) {
    const i = Math.floor((s.t - start) / MIN);
    if (i < 0 || i >= n) continue;
    const b = sum[i];
    b[0] += s.pH; b[1] += s.DO; b[2] += s.TDS; b[3] += s.NTU; b[4] += s.Temp; b[5]++;
  }
  const out: (Row | null)[] = new Array(n).fill(null);
  let last: Row | null = null, gap = 0;
  for (let i = 0; i < n; i++) {
    const b = sum[i];
    if (b[5]) { last = [b[0] / b[5], b[1] / b[5], b[2] / b[5], b[3] / b[5], b[4] / b[5]]; gap = 0; out[i] = last; }
    else if (last && ++gap <= FFILL) out[i] = last;
  }
  return out.slice(FFILL);
}

function doSmooth(b: (Row | null)[], i: number) {
  let s = 0, c = 0;
  for (let k = i - 4; k <= i; k++) if (k >= 0 && b[k]) { s += b[k]![1]; c++; }
  return c >= 3 ? s / c : null;
}

export function forecastDO(
  samples: Sample[],
  now = Date.now(),
  opts: { lastPollAt?: number; horizon?: ForecastHorizon } = {},
): Forecast {
  if (opts.lastPollAt != null && now - opts.lastPollAt > MAX_POLL_AGE)
    return { ok: false, reason: "Collector has not updated recently; no forecast." };

  const horizon: ForecastHorizon = opts.horizon ?? 120;
  const model = getForecastModel(horizon);

  // t = last COMPLETE minute (training rows are full-minute means)
  const tBucket = Math.floor(now / MIN) * MIN - MIN;
  const [lo, hi] = model.validHours;
  const hour = manilaHour(tBucket);
  const fmt24 = (h: number) => {
    const [hrs, mins] = splitHour(h);
    return `${hrs}:${mins}`;
  };
  if (hour < lo || hour > hi)
    return { ok: false, reason: `Forecast is validated only for ${fmt24(lo)}–${fmt24(hi)} (Asia/Manila).` };

  const b = buckets(samples, tBucket);
  const last = b[WINDOW - 1], doNow = doSmooth(b, WINDOW - 1), do15 = doSmooth(b, WINDOW - 16);
  const tempPrev = b[WINDOW - 16]?.[4];
  if (!last || doNow == null || do15 == null || tempPrev == null)
    return { ok: false, reason: "Not enough recent readings (need ~20 min of data)." };

  const x = [doNow, last[0], last[4], last[3], last[2], hour, doNow - do15, last[4] - tempPrev];
  let y = model.intercept;
  for (let i = 0; i < x.length; i++) y += ((x[i] - model.mean[i]) / model.scale[i]) * model.coef[i];

  return {
    ok: true,
    forecast: doNow + y,
    persistence: doNow,
    targetTime: tBucket + model.horizonMinutes * MIN,
    version: model.version,
    horizonMinutes: horizon,
  };
}
