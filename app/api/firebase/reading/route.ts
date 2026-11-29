import { parseFirebaseReading, type FirebaseResult } from "../../../../lib/firebase-reading";
import { configuredFirebase, fetchDeviceData } from "../../../../lib/firebase-source";

export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  const unavailable: FirebaseResult = { status: "unavailable" };

  try {
    const database = configuredFirebase();
    if (!database) return Response.json(unavailable, { status: 503, headers });
    const result = parseFirebaseReading(await fetchDeviceData(database));
    return Response.json(result, { status: result.status === "invalid" ? 502 : 200, headers });
  } catch {
    // Expose a retryable status without exposing deployment details.
  }
  return Response.json(unavailable, { status: 502, headers });
}
