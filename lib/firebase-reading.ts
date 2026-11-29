const fields = {
  ph: "An_Val0",
  do: "An_Val1",
  tds: "An_Val2",
  tur: "An_Val3",
  temp: "DS18_TempC",
} as const;

type Sensor = keyof typeof fields;

export type FirebaseReading = Record<Sensor, number | null>;
export type FirebaseResult =
  | { status: "ready"; reading: FirebaseReading }
  | { status: "empty" | "invalid" | "unavailable" };

function readNumber(value: unknown): number | null {
  if (typeof value !== "number" && (typeof value !== "string" || !value.trim())) return null;
  const result = Number(value);
  return Number.isFinite(result) ? result : null;
}

export function parseFirebaseReading(data: unknown): FirebaseResult {
  if (data === null) return { status: "empty" };
  if (typeof data !== "object" || Array.isArray(data)) return { status: "invalid" };
  const source = data as Record<string, unknown>;
  if (!Object.values(fields).some((field) => Object.hasOwn(source, field))) return { status: "invalid" };

  const read = (sensor: Sensor) => readNumber(source[fields[sensor]]);
  const ph = read("ph"), oxygen = read("do"), tds = read("tds"), turbidity = read("tur"), temperature = read("temp");
  return {
    status: "ready",
    reading: {
      ph: ph !== null && ph >= 0 && ph <= 14 ? ph : null,
      do: oxygen !== null && oxygen >= 0 ? oxygen : null,
      tds: tds !== null && tds >= 0 ? tds : null,
      tur: turbidity !== null && turbidity >= 0 ? turbidity : null,
      temp: temperature === -127 ? null : temperature,
    },
  };
}
