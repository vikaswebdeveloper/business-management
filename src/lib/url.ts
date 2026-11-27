import type { SP } from "@/lib/paginate";

/** builds "path?query" from the current search params with some values set or removed (null) */
export function buildHref(path: string, sp: SP, patch: Record<string, string | number | null | undefined> = {}, drop: string[] = []): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) {
    if (drop.includes(k)) continue;
    if (k in patch) continue;
    const val = Array.isArray(v) ? v[0] : v;
    if (val !== undefined && val !== "") p.set(k, val);
  }
  for (const [k, v] of Object.entries(patch)) {
    if (v !== null && v !== undefined && v !== "") p.set(k, String(v));
  }
  const qs = p.toString();
  return qs ? `${path}?${qs}` : path;
}
