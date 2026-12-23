import "server-only";
import { getCurrentUser, isOwner } from "@/lib/auth";

/** Owners (and administrators) inside a business only. Returns an error response, or null when allowed. */
export async function gstDownloadGuard(): Promise<Response | null> {
  const user = await getCurrentUser();
  if (!user) return new Response("Please log in", { status: 401 });
  if (!user.business) return new Response("Choose a business first", { status: 403 });
  if (!isOwner(user)) return new Response("Not allowed", { status: 403 });
  return null;
}

export function jsonDownload(data: unknown, filename: string): Response {
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename.replace(/[^A-Za-z0-9._-]/g, "_")}"`,
      "Cache-Control": "no-store",
    },
  });
}

/** "123" or "123.json" */
export const idFromParam = (s: string) => {
  const n = Number(s.replace(/\.json$/i, ""));
  return Number.isInteger(n) && n > 0 ? n : null;
};
