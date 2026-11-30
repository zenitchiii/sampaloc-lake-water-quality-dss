export const nav = {
  brand: "Sampaloc Lake",
  links: [
    { label: "Background", href: "#background" },
    { label: "Method", href: "#method" },
    { label: "Limitations", href: "#limitations" },
    { label: "Team", href: "#team" },
    { label: "FAQs", href: "#faqs" },
    { label: "Contact", href: "#contact" },
  ],
  dashboard: "Open dashboard",
  dashboardHref: "/dashboard",
};

export const hero = {
  eyebrow: "BS Computer Engineering thesis · LSPU Santa Cruz",
  before: "Development of an IoT-based Water Quality Monitoring System Using Multivariate Predictive Modeling of",
  highlight: "Dissolved Oxygen via Regression",
  after: "for Decision Support System of Sampaloc Lake",
  subtext: "A station-based monitoring website and a regression model for dissolved oxygen, built to support the San Pablo City LGU.",
  buttons: [
    { label: "Open dashboard", href: "/dashboard" },
    { label: "Read the background", href: "#background" },
  ],
};

export const facts = [
  { title: "Study site", text: "Sampaloc Lake, San Pablo City" },
  { title: "Parameters", text: "Five water-quality sensors" },
  { title: "Platform", text: "Patriarca et al., 2026 prototype" },
  { title: "Analysis", text: "Multiple linear regression" },
];

export const parameters = [
  { parameter: "Dissolved oxygen", unit: "mg/L", sensor: "Probe", guideline: "5.0–9.0" },
  { parameter: "Temperature", unit: "°C", sensor: "Probe", guideline: "25–32" },
  { parameter: "pH", unit: "—", sensor: "Probe", guideline: "6.5–8.5" },
  { parameter: "Turbidity", unit: "NTU", sensor: "Sensor", guideline: "1–50" },
  { parameter: "TDS", unit: "µS/cm", sensor: "Sensor", guideline: "50–800" },
];

export const photo = {
  src: "/images/sampaloc-lake.jpg",
  alt: "Sampaloc Lake, San Pablo City, seen from the shoreline",
  title: "Sampaloc Lake, San Pablo City.",
  credit: ["Photo: Ralff Nestor Nacor", "CC BY-SA 4.0", "Cropped to fit."],
  photoHref: "https://commons.wikimedia.org/wiki/File:Panorama_of_Sampalok_Lake,_San_Pablo_City,_Laguna.jpg",
  licenseHref: "https://creativecommons.org/licenses/by-sa/4.0/",
};

export const background = [
  { title: "The lake", text: "Sampaloc Lake in San Pablo City is the focus of this study." },
  { title: "The risk", text: "A January 2021 fish kill and daily changes in dissolved oxygen show why conditions need watching." },
  { title: "The gap", text: "An earlier prototype monitored conditions but did not estimate dissolved oxygen." },
];

export const objectives = [
  { title: "Build", text: "A station-based monitoring website for the lake." },
  { title: "Test", text: "The sensor readings and saved station visits." },
  { title: "Model", text: "Dissolved oxygen from the other water-quality parameters." },
  { title: "Evaluate", text: "The model against held-back observations." },
];

export const method = {
  flow: [
    { title: "Sensors", text: "Five water-quality probes at the station." },
    { title: "Wi-Fi / Firebase", text: "Readings are sent to Firebase for storage." },
    { title: "Dashboard", text: "Saved readings and station history are shown here." },
    { title: "DO estimate", text: "A regression model estimates dissolved oxygen." },
  ],
  regression: "Held-back days test the model using R-squared and RMSE.",
  validation: "Reference instruments and lab analysis check dissolved oxygen and pH readings.",
};

export const limitations = [
  "Readings appear after the device uploads them, not live.",
  "One prototype visits fixed stations, so visits are not simultaneous.",
  "Reference ranges are provisional and do not rate the whole lake.",
  "Dissolved oxygen is a model output, not a direct measurement.",
  "This is a student thesis, not an official monitoring service.",
];

export const team = {
  people: [
    { name: "Jimenez, Kenizzite D.", photo: "kenizzite-jimenez" },
    { name: "Reyes, Nathaniel E.", photo: "nathaniel-reyes" },
    { name: "Santos, Kyron H.", photo: "kyron-santos" },
    { name: "Silvestre, Jomari G.", photo: "jomari-silvestre" },
  ],
  credit: "Based on Patriarca et al. (2026), IoT-Based Water Quality Monitoring in Sampaloc Lake, Laguna.",
};

export const faqs = [
  {
    question: "What does the dashboard show?",
    answer: "The dashboard shows the latest sensor values and a history of saved readings.",
  },
  {
    question: "Are the readings live?",
    answer: "No. Readings appear after the device uploads them, and each station shows its own last-monitoring time.",
  },
  {
    question: "What does \"predicted DO\" mean?",
    answer: "It is a regression estimate of dissolved oxygen from temperature, pH, turbidity, and TDS, not a direct sensor reading.",
  },
  {
    question: "Can I download the data?",
    answer: "You can browse saved readings on the History page and download an Excel file there.",
  },
  {
    question: "Is this an official monitoring service?",
    answer: "No. It is a student thesis project, and the information is supplementary only.",
  },
];

export const references = [
  { label: "Cinco et al." },
  { label: "DENR DAO 2016-08" },
  { label: "Duka et al." },
  {
    label: "Patriarca et al. (2026)",
    note: "IoT-Based Water Quality Monitoring in Sampaloc Lake, Laguna, LSPU Santa Cruz Main Campus",
  },
  { label: "Staehr et al." },
];

export const contact = {
  campus: "LSPU Santa Cruz Main Campus",
  course: "BS Computer Engineering",
  representative: "Jomari Silvestre",
  email: "jomari.silvestre@lspu.edu.ph",
  facebook: "Jomari Silvestre",
};

export const footer = "LSPU Santa Cruz · Student thesis · Supplementary information only.";

export const headings = {
  background: "One lake. Five parameters. A clearer view.",
  objectives: "Four goals for this study.",
  method: "From sensor to screen.",
  limitations: "Where this study stops short",
  team: "The team",
  faqs: "Questions we expect.",
  references: "Key references",
  cta: "See how the lake is doing.",
  regression: "Regression",
  validation: "Validation",
};
