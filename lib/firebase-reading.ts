const fields = {
  ph: "An_Val0",
  do: "An_Val1",
  tds: "An_Raw2",
  tur: "An_Val3",
  temp: "DS18_TempC",
} as const;

type Sensor = keyof typeof fields;

export type FirebaseReading = Record<Sensor, number | null>;
export type Coordinates = { latitude: number; longitude: number };
export type FirebaseResult =
  | { status: "ready"; reading: FirebaseReading }
  | { status: "empty" | "invalid" | "unavailable" };

function readNumber(value: unknown): number | null {
  if (typeof value !== "number" && (typeof value !== "string" || !value.trim())) return null;
  const result = Number(value);
  return Number.isFinite(result) ? result : null;
}

function calibrateTds(raw: number | null): number | null {
  if (raw === null || raw <= 0 || raw > 1023) return null;

  const lowRaw = 27, lowConductivity = 84;
  const highRaw = 509, highConductivity = 1413;
  const conductivity = lowConductivity + (raw - lowRaw) *
    (highConductivity - lowConductivity) / (highRaw - lowRaw);
  return conductivity >= 0 ? Math.round(conductivity * 100) / 100 : null;
}

export function parseFirebaseCoordinates(data: unknown): Coordinates | null {
  if (data === null || typeof data !== "object") return null;
  const source = data as Record<string, unknown>;
  return parseCoordinates(source.GPS_Lat_Cur, source.GPS_Lon_Cur);
}

export function parseCoordinates(lat: unknown, lon: unknown): Coordinates | null {
  const latitude = readNumber(lat);
  const longitude = readNumber(lon);
  if (latitude === null || longitude === null || Math.abs(latitude) > 90 || Math.abs(longitude) > 180 ||
      (latitude === 0 && longitude === 0)) return null;
  return { latitude, longitude };
}

export function parseFirebaseReading(data: unknown): FirebaseResult {
  if (data === null) return { status: "empty" };
  if (typeof data !== "object" || Array.isArray(data)) return { status: "invalid" };
  const source = data as Record<string, unknown>;
  if (!Object.hasOwn(source, "An_Val2") && !Object.values(fields).some((field) => Object.hasOwn(source, field))) {
    return { status: "invalid" };
  }

  const read = (sensor: Sensor) => readNumber(source[fields[sensor]]);
  const ph = read("ph"), oxygen = read("do"), tds = read("tds"), turbidity = read("tur"), temperature = read("temp");
  return {
    status: "ready",
    reading: {
      ph: ph !== null && ph >= 0 && ph <= 14 ? ph : null,
      do: oxygen !== null && oxygen >= 0 ? oxygen : null,
      tds: calibrateTds(tds),
      tur: turbidity !== null && turbidity >= 0 ? turbidity : null,
      temp: temperature === -127 ? null : temperature,
    },
  };
}
