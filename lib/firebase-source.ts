const path = "/LSPU_WATER_QUALITY/Data.json";

export function gpsTrackingEnabled() {
  return process.env.GPS_STATION_TRACKING === "1";
}

export function configuredFirebase(): URL | null {
  const value = process.env.FIREBASE_DATABASE_URL?.trim();
  if (!value) return null;

  const url = new URL(value);
  if (url.protocol !== "https:" ||
      !/^([a-z0-9-]+\.firebaseio\.com|[a-z0-9-]+\.[a-z0-9-]+\.firebasedatabase\.app)$/.test(url.hostname) ||
      url.port || url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
    throw new Error("FIREBASE_DATABASE_URL must be a Firebase Realtime Database origin.");
  }
  return new URL(path, url);
}

export async function fetchDeviceData(endpoint: URL): Promise<unknown> {
  const response = await fetch(endpoint, {
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error("Firebase device read failed.");
  return response.json();
}
