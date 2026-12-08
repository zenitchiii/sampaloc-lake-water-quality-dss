const path = "/LSPU_WATER_QUALITY/Data.json";

export function gpsTrackingEnabled() {
  return process.env.GPS_STATION_TRACKING === "1";
}

const FIREBASE_HOST_RE = /^([a-z0-9-]+\.firebaseio\.com|[a-z0-9-]+\.[a-z0-9-]+\.firebasedatabase\.app)$/;

function parseFirebaseOrigin(envName: "FIREBASE_DATABASE_URL" | "HISTORY_FIREBASE_URL"): URL | null {
  const value = process.env[envName]?.trim();
  if (!value) return null;

  const url = new URL(value);
  if (
    url.protocol !== "https:" ||
    !FIREBASE_HOST_RE.test(url.hostname) ||
    url.port || url.username || url.password || url.pathname !== "/" || url.search || url.hash
  ) {
    throw new Error(`${envName} must be a Firebase Realtime Database origin.`);
  }
  return url;
}

export function configuredFirebase(): URL | null {
  const origin = parseFirebaseOrigin("FIREBASE_DATABASE_URL");
  return origin ? new URL(path, origin) : null;
}

export function configuredHistoryFirebase(): URL | null {
  return parseFirebaseOrigin("HISTORY_FIREBASE_URL");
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
