export type PrototypePartId =
  | "solar-panels"
  | "enclosure"
  | "controllers"
  | "lcd-display"
  | "power-system"
  | "gps-antenna"
  | "pontoons"
  | "water-drum"
  | "probe-do"
  | "probe-ph-tds"
  | "probe-temp-tur";

export type PrototypePartCategory = "Power" | "Structure" | "Electronics" | "Sensors";

export type Vec3 = [number, number, number];

export type PrototypePartSpec = {
  id: PrototypePartId;
  name: string;
  shortName: string;
  category: PrototypePartCategory;
  pinOrSpec: string;
  summary: string;
  details: string[];
  requiresOpenLid?: boolean;
  cameraPosition: Vec3;
  cameraTarget: Vec3;
  accent: string;
};

export type PrototypeCameraPreset = {
  id: "isometric" | "top" | "interior" | "underwater";
  label: string;
  position: Vec3;
  target: Vec3;
  openLid?: boolean;
  showWater?: boolean;
};

export const PROTOTYPE_CAMERA_PRESETS: PrototypeCameraPreset[] = [
  {
    id: "isometric",
    label: "3/4 View",
    position: [4.6, 3.1, 4.9],
    target: [0, 0.35, 0],
    openLid: false,
    showWater: true,
  },
  {
    id: "interior",
    label: "Interior",
    position: [2.2, 2.9, 2.7],
    target: [0, 1.05, 0],
    openLid: true,
    showWater: true,
  },
  {
    id: "underwater",
    label: "Sensors",
    position: [0.05, 0.45, 2.75],
    target: [0.0, 0.06, 0.88],
    openLid: false,
    showWater: false,
  },
  {
    id: "top",
    label: "Top",
    position: [0.01, 6.2, 0.9],
    target: [0, 0.6, 0],
    openLid: false,
    showWater: true,
  },
];

export const PROTOTYPE_PARTS: PrototypePartSpec[] = [
  {
    id: "solar-panels",
    name: "Twin 200W Solar Panels",
    shortName: "Solar Panels",
    category: "Power",
    pinOrSpec: "2 × 200W PV · Hinged lid",
    summary: "Two side-by-side solar panels acting as a hinged top lid over the electronics box.",
    details: [
      "Charges the 12V battery via the solar charge controller.",
      "Swings open for access to the LCD, switches, and boards.",
    ],
    cameraPosition: [3.2, 3.4, 3.2],
    cameraTarget: [0, 1.55, 0],
    accent: "#ff7a2f",
  },
  {
    id: "enclosure",
    name: "Electronics Enclosure",
    shortName: "Enclosure",
    category: "Structure",
    pinOrSpec: "Acrylic + plywood · 2× 80mm fans · 2× dual rocker switches",
    summary: "Square top housing with external red rocker switches and two 80mm cooling fans.",
    details: [
      "Side rocker switches power the rails and cooling fans.",
      "Dual horizontal 80mm fans ventilate the internal bay.",
    ],
    cameraPosition: [2.8, 2.0, 2.8],
    cameraTarget: [0, 1.1, 0],
    accent: "#ff7a2f",
  },
  {
    id: "controllers",
    name: "ESP32 & Arduino Nano",
    shortName: "ESP32 + Nano",
    category: "Electronics",
    pinOrSpec: "Arduino Nano (DAQ) · ESP32 (Wi-Fi gateway)",
    summary: "Dual-MCU setup splitting analog probe polling from Wi-Fi transmission.",
    details: [
      "Arduino Nano cycles relays to read pH, DO, and TDS sequentially.",
      "ESP32 reads temperature, turbidity, and GPS, then syncs every 15s.",
    ],
    requiresOpenLid: true,
    cameraPosition: [1.55, 2.5, 1.85],
    cameraTarget: [-0.15, 1.05, 0.05],
    accent: "#2563eb",
  },
  {
    id: "lcd-display",
    name: "20×4 I2C LCD (CN0296D)",
    shortName: "20×4 LCD",
    category: "Electronics",
    pinOrSpec: "I2C 0x27 · Top-left rim mount",
    summary: "Backlit 20×4 LCD mounted on the upper-left rim for on-site reading checks.",
    details: [
      "Displays status, pH, DO, TDS, turbidity, and temperature.",
      "Mirrors the latest reading from the live dashboard feed.",
    ],
    requiresOpenLid: true,
    cameraPosition: [-0.8, 2.55, 1.35],
    cameraTarget: [-0.2, 1.25, -0.25],
    accent: "#0ea5e9",
  },
  {
    id: "power-system",
    name: "12V Battery, Controller & Relays",
    shortName: "Power & Relays",
    category: "Power",
    pinOrSpec: "12V SLA · Solar controller · LM2596 5V · 3-ch relay",
    summary: "12V battery, charge controller, relays, and 5V regulators housed inside the enclosure.",
    details: [
      "LM2596 regulators step 12V down to 5V/3.3V for the boards and sensors.",
      "3-channel relay powers analog probes one at a time to prevent interference.",
    ],
    requiresOpenLid: true,
    cameraPosition: [0.05, 2.45, 1.85],
    cameraTarget: [0.0, 0.96, 0.14],
    accent: "#f59e0b",
  },
  {
    id: "gps-antenna",
    name: "NEO-6M GPS Module",
    shortName: "NEO-6M GPS",
    category: "Electronics",
    pinOrSpec: "ESP32 UART · RX D7 / TX D8",
    summary: "GPS receiver and ceramic puck mounted at the front-center rim under the solar lid.",
    details: [
      "Logs live latitude and longitude for each reading.",
      "Hidden beneath the solar lid until opened.",
    ],
    requiresOpenLid: true,
    cameraPosition: [0.2, 2.35, 1.75],
    cameraTarget: [0.0, 1.3, 0.38],
    accent: "#10b981",
  },
  {
    id: "pontoons",
    name: "PVC Pontoons & Aluminum Frame",
    shortName: "PVC Pontoons",
    category: "Structure",
    pinOrSpec: "4× sealed orange PVC pipes · 1.5×1.5 aluminum bars",
    summary: "Paired orange PVC outriggers joined by aluminum angle bars and diagonal braces.",
    details: [
      "Catamaran footprint keeps the buoy upright in lake chop.",
      "Front-center stainless T-bar holds the five sensor probes.",
    ],
    cameraPosition: [4.7, 2.05, 4.1],
    cameraTarget: [0, 0.05, 0],
    accent: "#ea580c",
  },
  {
    id: "water-drum",
    name: "Black Water Drum",
    shortName: "Buoy Drum",
    category: "Structure",
    pinOrSpec: "Black cylindrical HDPE drum",
    summary: "Flat-bottomed central drum providing main buoyancy beneath the electronics enclosure.",
    details: [
      "Keeps the electronics enclosure clear of the waterline.",
      "Clamped into the aluminum catamaran frame between the pontoons.",
    ],
    cameraPosition: [3.4, 0.45, 3.6],
    cameraTarget: [0, 0.1, 0],
    accent: "#334155",
  },
  {
    id: "probe-do",
    name: "SEN0237-A Dissolved Oxygen",
    shortName: "DO Probe",
    category: "Sensors",
    pinOrSpec: "Arduino A1/A2 · 0.61% lab error",
    summary: "Galvanic dissolved oxygen probe with 0.5M NaOH electrolyte.",
    details: [
      "Single-point 100% air-saturation calibration.",
      "10.16 mg/L vs. 10.10 mg/L CHEMPRO lab result.",
    ],
    cameraPosition: [-0.55, 0.38, 2.25],
    cameraTarget: [-0.32, 0.06, 0.88],
    accent: "#06b6d4",
  },
  {
    id: "probe-ph-tds",
    name: "pH-4502C & Analog TDS",
    shortName: "pH & TDS",
    category: "Sensors",
    pinOrSpec: "Arduino A0 & A1/A2 · 9.4% pH / 3.02% TDS error",
    summary: "Glass-electrode pH probe and two-electrode conductivity/TDS probe.",
    details: [
      "Two-point calibration: pH 4.00/9.18 and EC 84/1413 µS/cm.",
      "Relay-isolated to avoid ground-loop drift.",
    ],
    cameraPosition: [-0.1, 0.38, 2.25],
    cameraTarget: [-0.08, 0.06, 0.88],
    accent: "#8b5cf6",
  },
  {
    id: "probe-temp-tur",
    name: "DS18B20 Temp & SEN0189 Turbidity",
    shortName: "Temp & Turbidity",
    category: "Sensors",
    pinOrSpec: "ESP32 D4 & GPIO34 · 8.57% Temp / 1.99% Tur error",
    summary: "Waterproof 1-Wire stainless temperature probe and optical turbidity sensor.",
    details: [
      "DS18B20 reports digital temperature in °C.",
      "SEN0189 measures IR light scattering in NTU.",
    ],
    cameraPosition: [0.55, 0.38, 2.25],
    cameraTarget: [0.24, 0.08, 0.88],
    accent: "#14b8a6",
  },
];

export const PROTOTYPE_SUMMARY_SPECS = [
  { label: "Controllers", value: "Nano + ESP32", detail: "I2C / UART · FreeRTOS" },
  { label: "Power", value: "2 × 200W + 12V", detail: "Solar + LM2596 5V" },
  { label: "Sensors", value: "5 Probes", detail: "DO, pH, Temp, Tur, TDS" },
  { label: "Sync", value: "15s Interval", detail: "Firebase + ThingSpeak" },
] as const;

export function getPrototypePart(id: PrototypePartId): PrototypePartSpec {
  return PROTOTYPE_PARTS.find((part) => part.id === id) ?? PROTOTYPE_PARTS[0];
}
