import "server-only";
import { cache } from "react";
import { db } from "@/lib/db";
import { locOptions, locPartyWhere } from "@/lib/location-filter";

/** Location filter options for the active business, optionally only clients or only suppliers. */
export const getLocationOptions = cache(async (type?: "CLIENT" | "SUPPLIER") => {
  const places = await db.party.findMany({
    where: type ? { type } : {},
    select: { city: true, state: true, stateCode: true },
    distinct: ["city", "state", "stateCode"],
  });
  return locOptions(places);
});

/** The Location filter definition for FilterBar. */
export async function locationFilter(type?: "CLIENT" | "SUPPLIER") {
  return { key: "loc", label: "locations", options: await getLocationOptions(type) };
}

/** Ids of the parties at a location, or null when no location is chosen (everyone). */
export async function partyIdsAt(loc: string | undefined): Promise<Set<number> | null> {
  const where = locPartyWhere(loc);
  if (!where) return null;
  const rows = await db.party.findMany({ where, select: { id: true } });
  return new Set(rows.map((r) => r.id));
}
