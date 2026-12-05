import model from "./models/do-model-v1.json" with { type: "json" };

export type Sample = { t: number; pH: number; DO: number; TDS: number; NTU: number; Temp: number };
export type Forecast =
  | { ok: true; forecast: number; persistence: number; targetTime: number; version: string }
  | { ok: false; reason: string };

const MIN = 60_000;
const WINDOW = 21;   // buckets needed: DO_sm(t) and DO_sm(t-15) need minutes t-19..t
const FFILL = 10;    // max minutes a reading is carried forward (must equal FFILL_MIN in ml/features.py)
const MAX_POLL_AGE = 3 * MIN;

const manilaHour = (ms: number) => {
  const d = new Date(ms + 8 * 3600_000); // Asia/Manila = UTC+8, no DST
  return d.getUTCHours() + d.getUTCMinutes() / 60;
};

type Row = [number, number, number, number, number]; // pH DO TDS NTU Temp

/** 1-minute bucket means ending at bucket `end`, then forward-filled (the collector stores CHANGED readings only,
 *  so a missing minute means "unchanged", not "no data"). Mirrors resample('1min').mean().ffill(limit=10). */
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
  return out.slice(FFILL); // keep the last WINDOW buckets
}

/** rolling(5, min_periods=3) mean of DO ending at bucket i (training parity) */
function doSmooth(b: (Row | null)[], i: number) {
  let s = 0, c = 0;
  for (let k = i - 4; k <= i; k++) if (k >= 0 && b[k]) { s += b[k]![1]; c++; }
  return c >= 3 ? s / c : null;
}

/**
 * samples: history snapshots from at least the last ~35 min (21 min window + 10 min carry-in).
 * opts.lastPollAt: collector's meta.lastPollAt (ms). A steady sensor writes no new snapshots, so freshness
 * must come from the poll time, not from the newest snapshot.
 */
export function forecastDO(samples: Sample[], now = Date.now(), opts: { lastPollAt?: number } = {}): Forecast {
  if (opts.lastPollAt != null && now - opts.lastPollAt > MAX_POLL_AGE)
    return { ok: false, reason: "Collector has not updated recently; no forecast." };

  // t = last COMPLETE minute (training rows are full-minute means)
  const tBucket = Math.floor(now / MIN) * MIN - MIN;
  const [lo, hi] = model.validHours;
  const hour = manilaHour(tBucket);
  if (hour < lo || hour > hi) return { ok: false, reason: `Forecast is validated only for ${lo}:00–${hi}:00 (Asia/Manila).` };

  const b = buckets(samples, tBucket);
  const last = b[WINDOW - 1], doNow = doSmooth(b, WINDOW - 1), do15 = doSmooth(b, WINDOW - 16);
  const tempPrev = b[WINDOW - 16]?.[4];
  if (!last || doNow == null || do15 == null || tempPrev == null)
    return { ok: false, reason: "Not enough recent readings (need ~20 min of data)." };

  const x = [doNow, last[0], last[4], last[3], last[2], hour, doNow - do15, last[4] - tempPrev];
  let y = model.intercept;
  for (let i = 0; i < x.length; i++) y += ((x[i] - model.mean[i]) / model.scale[i]) * model.coef[i];

  return { ok: true, forecast: doNow + y, persistence: doNow, targetTime: tBucket + model.horizonMinutes * MIN, version: model.version };
}
