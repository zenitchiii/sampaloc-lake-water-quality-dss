import { parseFirebaseReading, type FirebaseResult } from "../../../../lib/firebase-reading";

const path = "/LSPU_WATER_QUALITY/Data.json";

function databaseEndpoint(value: string): URL {
  const url = new URL(value);
  if (url.protocol !== "https:" ||
      !/^([a-z0-9-]+\.firebaseio\.com|[a-z0-9-]+\.[a-z0-9-]+\.firebasedatabase\.app)$/.test(url.hostname) ||
      url.port || url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
    throw new Error("FIREBASE_DATABASE_URL must be a Firebase Realtime Database origin.");
  }
  return new URL(path, url);
}

export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  const database = process.env.FIREBASE_DATABASE_URL?.trim();
  const unavailable: FirebaseResult = { status: "unavailable" };
  if (!database) return Response.json(unavailable, { status: 503, headers });

  try {
    const response = await fetch(databaseEndpoint(database), {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    });
    if (response.ok) {
      const result = parseFirebaseReading(await response.json());
      return Response.json(result, { status: result.status === "invalid" ? 502 : 200, headers });
    }
  } catch {
    // Expose a retryable status without exposing deployment details.
  }
  return Response.json(unavailable, { status: 502, headers });
}
