export const nav = {
  brand: "Sampaloc Lake Water Quality Monitoring",
  links: [
    { label: "Background", href: "#background" },
    { label: "Method", href: "#method" },
    { label: "Team", href: "#team" },
    { label: "FAQs", href: "#faqs" },
    { label: "Contact", href: "#contact" },
  ],
  dashboard: "Open dashboard",
  dashboardHref: "/dashboard",
};

export const hero = {
  eyebrow: "BS Computer Engineering research · LSPU Santa Cruz",
  before: "Development of an IoT-based Water Quality Monitoring System Using Multivariate Predictive Modeling of",
  highlight: "Dissolved Oxygen via Regression",
  after: "for Decision Support System of Sampaloc Lake",
  subtext: "A moving prototype monitoring website and a regression model for dissolved oxygen, built to support the San Pablo City LGU.",
};

export const facts = [
  { title: "Study site", text: "Sampaloc Lake, San Pablo City" },
  { title: "Parameters", text: "Five water-quality sensors" },
  { title: "Platform", text: "Patriarca et al., 2026 prototype" },
  { title: "Analysis", text: "Multiple linear regression" },
];

export const parameters = [
  { parameter: "Dissolved oxygen", unit: "mg/L", guideline: "5.0–9.0" },
  { parameter: "Temperature", unit: "°C", guideline: "25–32" },
  { parameter: "pH", unit: "—", guideline: "6.5–8.5" },
  { parameter: "Turbidity", unit: "NTU", guideline: "1–50" },
  { parameter: "TDS", unit: "µS/cm", guideline: "50–800" },
];

export const photo = {
  src: "/images/sampaloc-lake.jpg",
  alt: "Sampaloc Lake, San Pablo City, seen from the shoreline",
  title: "Sampaloc Lake, San Pablo City.",
  credit: ["Photo: Ralff Nestor Nacor", "CC BY-SA 4.0"],
  photoHref: "https://commons.wikimedia.org/wiki/File:Panorama_of_Sampalok_Lake,_San_Pablo_City,_Laguna.jpg",
  licenseHref: "https://creativecommons.org/licenses/by-sa/4.0/",
};

export const background = [
  { title: "The lake", text: "Sampaloc Lake in San Pablo City is the focus of this study." },
  { title: "The risk", text: "A January 2021 fish kill and daily changes in dissolved oxygen show why conditions need watching." },
  { title: "The gap", text: "The earlier prototype logged live readings but did not forecast dissolved oxygen ahead of time." },
];

export const objectives = [
  { title: "Build", text: "A floating IoT monitoring website with a 3D prototype viewer for Sampaloc Lake." },
  { title: "Archive", text: "Continuous 15-second readings in Turso cloud SQLite with monthly Excel reports." },
  { title: "Model", text: "Multi-horizon (30 min–3 hr) dissolved oxygen forecasts using Ridge multiple linear regression." },
  { title: "Verify", text: "Compare predicted DO against recorded actuals and a persistence baseline every day." },
];

export const method = {
  flow: [
    { title: "Sensors", text: "Five water-quality probes on the solar-powered buoy." },
    { title: "Firebase & Turso", text: "Live readings upload to Firebase and archive every 15s into Turso." },
    { title: "Dashboard", text: "Near-real-time status, monthly history, 2-sheet Excel export, and 3D buoy." },
    { title: "DO forecast", text: "Ridge regression forecasts DO 30 min to 3 hr ahead with live verification." },
  ],
  regression: "Leave-one-day-out testing and live daily verification compare Ridge regression against a persistence baseline using RMSE, MAE, and R-squared.",
  validation: "Sensor accuracy was validated against certified CHEMPRO laboratory analysis in the predecessor prototype study.",
};

export const limitations = [
  "Readings represent surface water (epilimnion, ~0.2–0.3 m), not 5 m fish-cage depth.",
  "Readings appear after the device uploads them, not live.",
  "One prototype visits fixed stations, so visits are not simultaneous.",
  "Reference ranges are provisional and do not rate the whole lake.",
  "Predicted dissolved oxygen is an experimental model output, not a direct measurement.",
  "This is a student research project, not an official monitoring service.",
];

export const team = {
  people: [
    { name: "Jimenez, Kenizzite D.", photo: "kenizzite-jimenez" },
    { name: "Reyes, Nathaniel E.", photo: "nathaniel-reyes" },
    { name: "Santos, Kyron H.", photo: "kyron-santos" },
    { name: "Silvestre, Jomari G.", photo: "jomari-silvestre" },
  ],
};

export const faqs = [
  {
    question: "What does the dashboard show?",
    answer: "It shows the latest readings from five water-quality sensors (DO, temperature, pH, turbidity, and TDS/EC), a 3D map of Sampaloc Lake, timestamped history with monthly summaries, multi-horizon (30 min–3 hr) DO forecasts with live Predicted vs. Actual verification, regression model details, and an interactive 3D prototype viewer.",
  },
  {
    question: "Are the readings live?",
    answer: "Near-real time. The floating buoy cycles through its probes and uploads to Firebase, and our collector polls for changed readings every 15 seconds into Turso cloud SQLite. The dashboard shows the collector status and capture time in Philippine Time (PHT).",
  },
  {
    question: "What does \"predicted DO\" mean?",
    answer: "It is an experimental multi-horizon (30 min, 1 hr, 2 hr, and 3 hr) dissolved oxygen forecast from a Ridge multiple linear regression model using recent DO, pH, temperature, turbidity, TDS/EC, time of day, and 15-minute trends during daytime PHT hours. It is shown beside a persistence baseline and live Predicted vs. Actual verification.",
  },
  {
    question: "Can I download the data?",
    answer: "Yes. Open the History page, filter by Today, Month, or All dates, and click Download Excel to export a 2-sheet workbook (Summary + Sensor snapshots) with PHT timestamps and measurement units.",
  },
  {
    question: "Is this an official monitoring service?",
    answer: "No. This is a BS Computer Engineering student research project at LSPU Santa Cruz building on the Palconan et al. (2026) IoT prototype. All readings, provisional reference ranges, and experimental forecasts are supplementary decision-support information only.",
  },
];

export const contact = {
  campus: "LSPU Santa Cruz Main Campus",
  course: "BS Computer Engineering",
  representative: "Jomari Silvestre",
  email: "jomari.silvestre@lspu.edu.ph",
  facebook: "Jomari Silvestre",
};

export const footer = "© 2026 Sampaloc Lake Water Quality Monitoring · LSPU Santa Cruz BS CpE student research · Supplementary information only.";

export const headings = {
  background: "One lake. Five parameters. A clearer view.",
  objectives: "Four goals for this study.",
  method: "From sensor to screen.",
  team: "The team",
  faqs: "Questions we expect.",
  cta: "See how the lake is doing.",
  regression: "Regression",
  validation: "Validation",
};
