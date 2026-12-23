import { timingSafeEqual } from "node:crypto";
import { rawDb } from "@/lib/db-raw";
import { resetDemo } from "@/lib/demo-reset";

// Vercel calls this once a week (see vercel.json) with "Authorization: Bearer <CRON_SECRET>".
// Anyone else gets 401, and without CRON_SECRET set it does nothing at all.
export const maxDuration = 60;

function authorised(header: string | null): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16 || !header) return false;
  const a = Buffer.from(header);
  const b = Buffer.from(`Bearer ${secret}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET(request: Request) {
  if (!authorised(request.headers.get("authorization"))) return new Response("Unauthorised", { status: 401 });
  const started = Date.now();
  const done = await resetDemo(rawDb);
  if (!done) return Response.json({ ok: false, error: "No demo account found" }, { status: 404 });
  return Response.json({ ok: true, businessId: done.businessId, seconds: Math.round((Date.now() - started) / 1000) });
}
