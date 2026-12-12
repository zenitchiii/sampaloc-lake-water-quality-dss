/**
 * Train multi-horizon Ridge DO forecast artifacts (30m, 1h, 2h, 3h) with LODO cross-validation.
 * Applies a Hampel 5-min spike filter, 1-min mean + 10-min forward-fill, and StandardScaler + Ridge delta prediction.
 *
 * Usage:
 *   npm run train:models -- --file path/to/feb.xlsx --out lib/models/do-models-v1.json --tag v1.2-feb2026
 */
import { writeFileSync } from "node:fs";
import ExcelJS from "exceljs";

type RawRow = { phtMs: number; pH: number | null; DO: number | null; TDS: number | null; NTU: number | null; Temp: number | null };
type Pair = { day: string; x: number[]; doSm: number; target: number };

const ALL_FEATS = ["DO_sm", "pH", "Temp", "NTU", "TDS", "hour", "dDO15", "dT15"] as const;
const CORE_FEATS = ["DO_sm", "pH", "Temp", "hour", "dDO15", "dT15"] as const;
const HORIZONS = [
  { horizonMinutes: 30, label: "30m", validHours: [9, 15.5] as [number, number] },
  { horizonMinutes: 60, label: "1h", validHours: [9, 15] as [number, number] },
  { horizonMinutes: 120, label: "2h", validHours: [9, 14] as [number, number] },
  { horizonMinutes: 180, label: "3h", validHours: [9, 13] as [number, number] },
];
const ALPHAS = [10, 100, 1000, 3000];
const FFILL_MIN = 10;
const PHT_OFFSET = 8 * 3600_000;

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

function hampelFilter(rows: RawRow[], key: "pH" | "DO" | "TDS" | "NTU", halfWindowMs = 150_000, k = 6): void {
  const masked: (number | null)[] = rows.map((r) => r[key]);
  for (let i = 0; i < rows.length; i++) {
    const val = rows[i][key];
    if (val === null) continue;
    const t0 = rows[i].phtMs;
    const win: number[] = [];
    for (let j = i; j >= 0 && t0 - rows[j].phtMs <= halfWindowMs; j--) {
      if (rows[j][key] !== null) win.push(rows[j][key]!);
    }
    for (let j = i + 1; j < rows.length && rows[j].phtMs - t0 <= halfWindowMs; j++) {
      if (rows[j][key] !== null) win.push(rows[j][key]!);
    }
    if (win.length < 3) continue;
    const med = median(win);
    const mad = Math.max(median(win.map((v) => Math.abs(v - med))), 1e-6);
    if (Math.abs(val - med) > k * 1.4826 * mad) masked[i] = null;
  }
  for (let i = 0; i < rows.length; i++) rows[i][key] = masked[i];
}

function solveLinear(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let i = 0; i < n; i++) {
    let maxR = i;
    for (let r = i + 1; r < n; r++) if (Math.abs(M[r][i]) > Math.abs(M[maxR][i])) maxR = r;
    [M[i], M[maxR]] = [M[maxR], M[i]];
    for (let r = i + 1; r < n; r++) {
      const f = M[r][i] / M[i][i];
      for (let c = i; c <= n; c++) M[r][c] -= f * M[i][c];
    }
  }
  const x = new Array<number>(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let s = M[i][n];
    for (let c = i + 1; c < n; c++) s -= M[i][c] * x[c];
    x[i] = s / M[i][i];
  }
  return x;
}

function fitRidge(X: number[][], y: number[], alpha: number) {
  const n = X.length;
  const p = X[0].length;
  const mean = new Array<number>(p).fill(0);
  const scale = new Array<number>(p).fill(0);
  for (let j = 0; j < p; j++) {
    for (let i = 0; i < n; i++) mean[j] += X[i][j];
    mean[j] /= n;
    for (let i = 0; i < n; i++) scale[j] += (X[i][j] - mean[j]) ** 2;
    scale[j] = Math.sqrt(scale[j] / n) || 1;
  }
  const Xs = X.map((row) => row.map((v, j) => (v - mean[j]) / scale[j]));
  const yMean = y.reduce((a, b) => a + b, 0) / n;
  const yc = y.map((v) => v - yMean);
  const AtA = Array.from({ length: p }, (_, i) => Array.from({ length: p }, (_, j) => (i === j ? alpha : 0)));
  const Aty = new Array<number>(p).fill(0);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < p; j++) {
      Aty[j] += Xs[i][j] * yc[i];
      for (let k = 0; k < p; k++) AtA[j][k] += Xs[i][j] * Xs[i][k];
    }
  }
  return { mean, scale, coef: solveLinear(AtA, Aty), intercept: yMean };
}

function predictDelta(m: { mean: number[]; scale: number[]; coef: number[]; intercept: number }, x: number[]): number {
  let y = m.intercept;
  for (let j = 0; j < x.length; j++) y += ((x[j] - m.mean[j]) / m.scale[j]) * m.coef[j];
  return y;
}

async function loadWorkbookDays(filePath: string, through?: string): Promise<Map<string, RawRow[]>> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(filePath);
  const allRows: RawRow[] = [];

  for (const ws of wb.worksheets) {
    if (ws.name === "Summary") continue;
    const hdr: string[] = [];
    ws.getRow(1).eachCell((cell, idx) => { hdr[idx] = String(cell.value ?? ""); });
    const find = (re: RegExp) => hdr.findIndex((h) => h && re.test(h));
    const iTs = find(/date|time|timestamp/i);
    const iNTU = find(/turbid|ntu/i);
    const iTDS = find(/tds|solids|salinity|conductiv/i);
    const iTemp = find(/temp/i);
    const iDO = find(/dissolv|oxygen|\bdo\b|do[ _(]/i);
    const iPH = find(/^\s*ph\b|\bph\b|ph level/i);
    if (iTs < 0 || iDO < 0 || iPH < 0 || iTemp < 0) continue;

    ws.eachRow((row, rn) => {
      if (rn === 1) return;
      const tv = row.getCell(iTs).value;
      let phtMs = NaN;
      if (tv instanceof Date) phtMs = tv.getTime();
      else if (typeof tv === "string") {
        const parsed = Date.parse(tv);
        if (Number.isFinite(parsed)) phtMs = /[zZ]|[+-]\d{2}:?\d{2}$/.test(tv.trim()) ? parsed + PHT_OFFSET : parsed;
      }
      if (!Number.isFinite(phtMs)) return;
      const num = (idx: number) => {
        if (idx < 0) return null;
        const v = Number(row.getCell(idx).value);
        return Number.isFinite(v) ? v : null;
      };
      allRows.push({ phtMs, pH: num(iPH), DO: num(iDO), TDS: num(iTDS), NTU: num(iNTU), Temp: num(iTemp) });
    });
  }

  allRows.sort((a, b) => a.phtMs - b.phtMs);
  const deduped: RawRow[] = [];
  for (const r of allRows) {
    if (!deduped.length || deduped[deduped.length - 1].phtMs !== r.phtMs) deduped.push(r);
  }

  for (const key of ["pH", "DO", "TDS", "NTU"] as const) hampelFilter(deduped, key);

  const byDay = new Map<string, RawRow[]>();
  for (const r of deduped) {
    const day = new Date(r.phtMs).toISOString().slice(0, 10);
    if (through && day > through) continue;
    const list = byDay.get(day);
    if (list) list.push(r);
    else byDay.set(day, [r]);
  }
  return byDay;
}

function buildPairs(
  byDay: Map<string, RawRow[]>,
  horizonMinutes: number,
  validHours: [number, number],
  coreOnly: boolean,
): Pair[] {
  const pairs: Pair[] = [];
  for (const [day, list] of byDay) {
    const buckets = new Map<number, { sum: number[]; cnt: number[] }>();
    for (const r of list) {
      const m = Math.floor(r.phtMs / 60_000);
      let b = buckets.get(m);
      if (!b) {
        b = { sum: [0, 0, 0, 0, 0], cnt: [0, 0, 0, 0, 0] };
        buckets.set(m, b);
      }
      const vals = [r.pH, r.DO, r.TDS, r.NTU, r.Temp];
      for (let i = 0; i < 5; i++) {
        if (vals[i] !== null) { b.sum[i] += vals[i]!; b.cnt[i] += 1; }
      }
    }
    const mins = [...buckets.keys()].sort((a, b) => a - b);
    if (!mins.length) continue;
    const start = mins[0];
    const end = mins[mins.length - 1];
    const grid = new Map<number, (number | null)[]>();
    const last: (number | null)[] = [null, null, null, null, null];
    const gap = [0, 0, 0, 0, 0];
    for (let m = start; m <= end; m++) {
      const b = buckets.get(m);
      const row: (number | null)[] = [null, null, null, null, null];
      for (let i = 0; i < 5; i++) {
        if (b && b.cnt[i] > 0) {
          last[i] = b.sum[i] / b.cnt[i];
          gap[i] = 0;
          row[i] = last[i];
        } else if (last[i] !== null && ++gap[i] <= FFILL_MIN) {
          row[i] = last[i];
        }
      }
      grid.set(m, row);
    }

    const doSm = (m: number): number | null => {
      let s = 0, c = 0;
      for (let k = m - 4; k <= m; k++) {
        const v = grid.get(k)?.[1];
        if (v !== null && v !== undefined) { s += v; c += 1; }
      }
      return c >= 3 ? s / c : null;
    };

    for (let m = start; m <= end; m++) {
      const d = new Date(m * 60_000);
      const hr = d.getUTCHours() + d.getUTCMinutes() / 60;
      if (hr < validHours[0] || hr > validHours[1]) continue;
      const cur = grid.get(m);
      const prev = grid.get(m - 15);
      const fut = grid.get(m + horizonMinutes);
      const sm0 = doSm(m);
      const sm15 = doSm(m - 15);
      if (!cur || !prev || !fut || sm0 === null || sm15 === null) continue;
      if (cur[0] === null || cur[4] === null || prev[4] === null || fut[1] === null) continue;
      if (!coreOnly && (cur[2] === null || cur[3] === null)) continue;
      pairs.push({
        day,
        x: coreOnly
          ? [sm0, cur[0], cur[4], hr, sm0 - sm15, cur[4] - prev[4]]
          : [sm0, cur[0], cur[4], cur[3]!, cur[2]!, hr, sm0 - sm15, cur[4] - prev[4]],
        doSm: sm0,
        target: fut[1],
      });
    }
  }
  return pairs;
}

async function main() {
  const args = process.argv.slice(2);
  const getArg = (name: string) => {
    const idx = args.indexOf(name);
    return idx >= 0 ? args[idx + 1] : undefined;
  };
  const file = getArg("--file");
  const out = getArg("--out") ?? "lib/models/do-models-v1.json";
  const tag = getArg("--tag") ?? "v1.2-feb2026";
  const through = getArg("--through") ?? null;
  const coreOnly = args.includes("--core-only");
  const feats = coreOnly ? CORE_FEATS : ALL_FEATS;
  if (!file) throw new Error("Provide --file <path-to-xlsx>");

  const byDay = await loadWorkbookDays(file, through ?? undefined);
  const bundle: Record<string, unknown> = {};

  for (const cfg of HORIZONS) {
    const pairs = buildPairs(byDay, cfg.horizonMinutes, cfg.validHours, coreOnly);
    const daysU = [...new Set(pairs.map((p) => p.day))];
    let best: { alpha: number; rmse: number; bRmse: number; wins: number } | null = null;

    for (const alpha of ALPHAS) {
      let seM = 0, seB = 0, wins = 0;
      for (const d of daysU) {
        const tr = pairs.filter((p) => p.day !== d);
        const te = pairs.filter((p) => p.day === d);
        if (!tr.length || !te.length) continue;
        const m = fitRidge(tr.map((p) => p.x), tr.map((p) => p.target - p.doSm), alpha);
        let dM = 0, dB = 0;
        for (const p of te) {
          const yh = p.doSm + predictDelta(m, p.x);
          const em = Math.abs(yh - p.target);
          const eb = Math.abs(p.doSm - p.target);
          seM += em * em; seB += eb * eb; dM += em; dB += eb;
        }
        if (dM < dB) wins += 1;
      }
      const rmse = Math.sqrt(seM / pairs.length);
      const bRmse = Math.sqrt(seB / pairs.length);
      if (!best || rmse < best.rmse) best = { alpha, rmse, bRmse, wins };
    }

    const fitted = fitRidge(pairs.map((p) => p.x), pairs.map((p) => p.target - p.doSm), best!.alpha);
    const artifact = {
      version: `do-${cfg.label}-${tag}`,
      horizonMinutes: cfg.horizonMinutes,
      validHours: cfg.validHours,
      features: [...feats],
      mean: fitted.mean,
      scale: fitted.scale,
      coef: fitted.coef,
      intercept: fitted.intercept,
      trainedOn: {
        days: daysU.length,
        pairs: pairs.length,
        through,
        alpha: best!.alpha,
        lodoRMSE: Number(best!.rmse.toFixed(3)),
        persistenceRMSE: Number(best!.bRmse.toFixed(3)),
        beatsPersistenceDays: `${best!.wins}/${daysU.length}`,
      },
      baseline: "persistence",
      note: `Predicts DO(t+${cfg.label}) - DO_sm(t); add back DO_sm(t).`,
    };
    bundle[String(cfg.horizonMinutes)] = artifact;
    console.log(
      `${cfg.label} (${cfg.validHours[0]}–${cfg.validHours[1]}h): pairs=${pairs.length} days=${daysU.length} alpha=${best!.alpha} LODO RMSE=${best!.rmse.toFixed(3)} vs persist=${best!.bRmse.toFixed(3)} (${best!.wins}/${daysU.length})`,
    );
  }

  writeFileSync(out, JSON.stringify(bundle, null, 2) + "\n", "utf8");
  console.log(`Wrote ${out}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
