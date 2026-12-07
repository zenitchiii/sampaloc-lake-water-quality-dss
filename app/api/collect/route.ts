import { timingSafeEqual } from "node:crypto";
import { collectOnce } from "../../../lib/station-collector.ts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" };

function isAuthorized(request: Request, secret: string): boolean {
  const auth = request.headers.get("authorization") ?? "";
  const prefix = "Bearer ";
  if (!auth.startsWith(prefix)) return false;
  const provided = Buffer.from(auth.slice(prefix.length));
  const expected = Buffer.from(secret);
  return provided.length === expected.length && timingSafeEqual(provided, expected);
}

async function handle(request: Request) {
  const secret = process.env.COLLECTOR_SECRET?.trim();
  if (!secret) {
    return Response.json({ ok: false, reason: "COLLECTOR_SECRET is not configured." }, { status: 503, headers });
  }
  if (!isAuthorized(request, secret)) {
    return Response.json({ ok: false, reason: "Unauthorized." }, { status: 401, headers });
  }
  try {
    const result = await collectOnce(Date.now());
    return Response.json(result, { status: result.ok ? 200 : 503, headers });
  } catch {
    return Response.json({ ok: false, reason: "Collection cycle failed." }, { status: 503, headers });
  }
}

export async function POST(request: Request) {
  return handle(request);
}

export async function GET(request: Request) {
  return handle(request);
}
