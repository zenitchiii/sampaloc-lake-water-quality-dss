export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NEXT_PHASE === "phase-production-build") return;
  if (process.env.VERCEL === "1") return;
  const { startStationCollector } = await import("./lib/station-collector");
  startStationCollector();
}
