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

export function configuredHistoryFirebase(): URL | null {
  const value = process.env.HISTORY_FIREBASE_URL?.trim();
  if (!value) return null;

  const url = new URL(value);
  if (url.protocol !== "https:" ||
      !/^([a-z0-9-]+\.firebaseio\.com|[a-z0-9-]+\.[a-z0-9-]+\.firebasedatabase\.app)$/.test(url.hostname) ||
      url.port || url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
    throw new Error("HISTORY_FIREBASE_URL must be a Firebase Realtime Database origin.");
  }
  return url;
}

export function historyAuth(): string | null {
  return process.env.HISTORY_FIREBASE_SECRET?.trim() || null;
}

export async function firebaseRequest(endpoint: URL, secret: string, method = "GET", body?: unknown, impl: typeof fetch = fetch): Promise<unknown> {
  const url = new URL(endpoint);
  url.searchParams.set("auth", secret);
  const response = await impl(url, {
    method,
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(5000),
    ...(body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  });
  if (!response.ok) {
    const safe = new URL(url);
    safe.searchParams.delete("auth");
    throw new Error(`Firebase history request failed: ${response.status} ${safe.pathname}${safe.search}`);
  }
  return response.json();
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
