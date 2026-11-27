import "server-only";
import { connection } from "next/server";
import {
  defaultRange,
  parseISODate,
  todayDate,
  type DateRange,
} from "@/lib/dates";
import type { SP } from "@/lib/paginate";

/** opt in to request-time rendering (needed before reading the database or the clock) */
export async function fresh(): Promise<void> {
  await connection();
}

export function one(sp: SP, key: string): string | undefined {
  const v = sp[key];
  return Array.isArray(v) ? v[0] : v;
}

export function rangeFromSearch(sp: SP, today: Date): DateRange {
  const def = defaultRange(today);
  const from = parseISODate(one(sp, "from")) ?? def.from;
  const to = parseISODate(one(sp, "to")) ?? def.to;
  return from.getTime() <= to.getTime() ? { from, to } : { from: to, to: from };
}

export async function requestRange(searchParams: Promise<SP>) {
  await connection();
  const sp = await searchParams;
  const today = todayDate();
  const range = rangeFromSearch(sp, today);
  return { sp, range, from: range.from, to: range.to, today };
}
