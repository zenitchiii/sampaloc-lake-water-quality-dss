// shortcut: deterministic prototype data, replace with the Firebase contract when supplied.
export const PARAMETERS = {
  do: { n: "Dissolved oxygen", s: "DO", u: "mg/L", lo: 5, hi: 9, y: [2, 10], d: 1 },
  temp: { n: "Temperature", s: "Temp", u: "°C", lo: 25, hi: 32, y: [20, 34], d: 1 },
  ph: { n: "pH", s: "pH", u: "", lo: 6.5, hi: 8.5, y: [5.5, 9.5], d: 1 },
  tur: { n: "Turbidity", s: "Turbidity", u: "NTU", lo: 1, hi: 50, y: [0, 60], d: 0 },
  tds: { n: "TDS", s: "TDS", u: "µS/cm", lo: 50, hi: 800, y: [0, 900], d: 0 },
};

export type Parameter = keyof typeof PARAMETERS;
export const PARAMETER_KEYS = Object.keys(PARAMETERS) as Parameter[];
export function rangeStatus(key: Parameter, value: number | null) {
  if (value === null || !Number.isFinite(value)) return "Unavailable";
  return value < PARAMETERS[key].lo ? "Below Normal" : value > PARAMETERS[key].hi ? "Above Normal" : "Normal";
}

export const formatValue = (key: Parameter, value: number) => value.toFixed(PARAMETERS[key].d);
export const unit = (key: Parameter) => PARAMETERS[key].u ? " " + PARAMETERS[key].u : "";

const DAY = 86400000;

export function dateBounds(start: string, end: string): [number, number] | null {
  const parse = (value: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return NaN;
    const time = Date.parse(`${value}T00:00:00+08:00`);
    return Number.isFinite(time) && new Date(time + 8 * 3600000).toISOString().slice(0, 10) === value ? time : NaN;
  };
  const from = parse(start), through = parse(end);
  return Number.isFinite(from) && Number.isFinite(through) && from <= through ? [from, through + DAY] : null;
}

export const dateInput = (time: number) => new Date(time + 8 * 3600000).toISOString().slice(0, 10);
export { formatShortTime as formatTime } from "./pht-time.ts";
export function nearestPoint(times: number[], target: number): number {
  return times.reduce((nearest, time, index) => Math.abs(time - target) < Math.abs(times[nearest] - target) ? index : nearest, 0);
}
