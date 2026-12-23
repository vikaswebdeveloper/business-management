import type { Prisma } from "@/generated/prisma/client";
import { GST_STATES } from "@/lib/gst";

// The "Location" filter (URL param `loc`): either a city name, or "state:<state name>" for a whole state.
// Pure helpers, shared by the list pages, the Excel export and the unit tests.

export const LOC_PARAM = "loc";
const STATE_PREFIX = "state:";

export type PartyPlace = { city: string | null; state: string | null; stateCode?: string | null };

/** The party's state name, from its typed state or its GST state code. */
export function placeState(p: PartyPlace): string {
  const typed = p.state?.trim();
  if (typed) return typed;
  return p.stateCode ? (GST_STATES[p.stateCode] ?? "") : "";
}

export function readLoc(v: string | string[] | undefined): string | undefined {
  const x = (Array.isArray(v) ? v[0] : v)?.trim();
  return x ? x : undefined;
}

/** Prisma condition on the party for a `loc` value. */
export function locPartyWhere(loc: string | undefined): Prisma.PartyWhereInput | undefined {
  if (!loc) return undefined;
  if (loc.startsWith(STATE_PREFIX)) {
    const name = loc.slice(STATE_PREFIX.length);
    const code = Object.entries(GST_STATES).find(([, n]) => n.toLowerCase() === name.toLowerCase())?.[0];
    return {
      OR: [{ state: { equals: name, mode: "insensitive" } }, ...(code ? [{ stateCode: code, OR: [{ state: null }, { state: "" }] }] : [])],
    };
  }
  return { city: { equals: loc, mode: "insensitive" } };
}

/** Same test in memory, for pages that already hold the parties (ledger, ageing). */
export function matchesLoc(p: PartyPlace, loc: string | undefined): boolean {
  if (!loc) return true;
  if (loc.startsWith(STATE_PREFIX)) return placeState(p).toLowerCase() === loc.slice(STATE_PREFIX.length).toLowerCase();
  return (p.city ?? "").trim().toLowerCase() === loc.toLowerCase();
}

/** Filter options: every city ("Surat, Gujarat"), then every state ("All of Gujarat"). */
export function locOptions(places: PartyPlace[]): { value: string; label: string }[] {
  const cities = new Map<string, string>();
  const states = new Set<string>();
  for (const p of places) {
    const st = placeState(p);
    if (st) states.add(st);
    const city = p.city?.trim();
    if (!city) continue;
    const key = city.toLowerCase();
    if (!cities.has(key)) cities.set(key, st ? `${city}, ${st}` : city);
  }
  const byLabel = (a: { label: string }, b: { label: string }) => a.label.localeCompare(b.label);
  const cityOpts = [...cities.entries()].map(([, label]) => ({ value: label.split(",")[0], label })).sort(byLabel);
  const stateOpts = [...states].map((s) => ({ value: `${STATE_PREFIX}${s}`, label: `All of ${s}` })).sort(byLabel);
  return [...cityOpts, ...stateOpts];
}
