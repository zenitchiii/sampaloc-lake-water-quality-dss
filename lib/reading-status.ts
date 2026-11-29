import { PARAMETERS, type Parameter } from "./mock-data.ts";

// Study tables 8–12 use separate cutoffs for some below- and above-normal readings.
export function readingStatus(parameter: Parameter, value: number | null) {
  if (value === null || !Number.isFinite(value)) return null;

  const { lo, hi } = PARAMETERS[parameter];
  const lowCutoff = parameter === "temp" ? 22 : lo;
  if (value < lowCutoff) return "Low";
  if (value >= lo && value <= hi) return "Normal";

  // The study marked its above-normal dissolved oxygen measurements acceptable.
  if (parameter === "do") return "Above range";
  if (parameter === "tds") return value >= 900 && value <= 1000 ? "Critical" : "Outside range";
  return value > hi ? "Critical" : "Outside range";
}
