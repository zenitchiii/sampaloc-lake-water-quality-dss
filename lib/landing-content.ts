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
  { title: "Build", text: "A moving prototype monitoring website for the lake." },
  { title: "Test", text: "The sensor readings and saved station visits." },
  { title: "Model", text: "Two-hour dissolved oxygen forecasts using Ridge multiple linear regression." },
  { title: "Evaluate", text: "The model against held-back observations." },
];

export const method = {
  flow: [
    { title: "Sensors", text: "Five water-quality probes at the station." },
    { title: "Wi-Fi / Firebase", text: "Readings are sent to Firebase for storage." },
    { title: "Dashboard", text: "Saved readings and station history are shown here." },
    { title: "DO forecast", text: "A Ridge regression model predicts DO two hours ahead." },
  ],
  regression: "Leave-one-day-out testing compares Ridge regression against a persistence baseline using RMSE, MAE, and R-squared.",
  validation: "Sensor accuracy was validated against certified CHEMPRO laboratory analysis in the predecessor prototype study.",
};

export const limitations = [
  "Readings appear after the device uploads them, not live.",
  "One prototype visits fixed stations, so visits are not simultaneous.",
  "Reference ranges are provisional and do not rate the whole lake.",
  "Dissolved oxygen is a model output, not a direct measurement.",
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
    answer: "It shows the latest readings from five water-quality sensors (DO, temperature, pH, turbidity, and TDS/EC), a 3D map of Sampaloc Lake, timestamped sensor history with charts, an experimental 2-hour DO forecast, and the regression model details.",
  },
  {
    question: "Are the readings live?",
    answer: "Near-real time. The floating buoy cycles through its probes and uploads to Firebase, and our server polls for changed readings every 15 seconds. The dashboard shows the collector status and capture time in Philippine Time (PHT).",
  },
  {
    question: "What does \"predicted DO\" mean?",
    answer: "It is an experimental 2-hour-ahead dissolved oxygen forecast from a Ridge multiple linear regression model using recent DO, pH, temperature, turbidity, TDS/EC, time of day, and 15-minute trends (valid for 9:00 AM–2:00 PM PHT inputs). It is shown beside a persistence baseline and is not a direct sensor reading.",
  },
  {
    question: "Can I download the data?",
    answer: "Yes. Open the History page, filter by date (Today, Pick a date, or All) or station, and click Download Excel to export every matching snapshot with PHT timestamps and measurement units.",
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

export const footer = "LSPU Santa Cruz · Student research · Supplementary information only.";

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
