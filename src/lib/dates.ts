// Dates are stored as UTC midnight of the calendar date. All formatting uses UTC parts.

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAY = 86400000;
/** India Standard Time is UTC + 5:30 all year (no daylight saving) */
const IST_OFFSET = 330 * 60000;

/** the same instant, shifted so that its UTC parts read as the wall clock in India */
function inIndia(d: Date): Date {
  return new Date(d.getTime() + IST_OFFSET);
}

export function utc(y: number, m: number, d: number): Date {
  return new Date(Date.UTC(y, m, d));
}

/**
 * Today's calendar date in India, as UTC midnight. Works the same whatever time zone the server runs in (Vercel runs
 * in UTC, so between midnight and 5:30 in the morning the server clock is still on the previous day).
 */
export function todayDate(now = new Date()): Date {
  const d = inIndia(now);
  return utc(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

export function toISODate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function parseISODate(s: string | null | undefined): Date | null {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const d = new Date(`${s}T00:00:00.000Z`);
  return Number.isNaN(d.getTime()) || toISODate(d) !== s ? null : d;
}

export function addDays(d: Date, n: number): Date {
  return new Date(d.getTime() + n * DAY);
}

export function addMonths(d: Date, n: number): Date {
  return utc(d.getUTCFullYear(), d.getUTCMonth() + n, 1);
}

export function daysBetween(a: Date, b: Date): number {
  return Math.floor((b.getTime() - a.getTime()) / DAY);
}

export function startOfMonth(d: Date): Date {
  return utc(d.getUTCFullYear(), d.getUTCMonth(), 1);
}

/** dd MMM yyyy */
export function fmtDate(d: Date | string | null | undefined): string {
  if (!d) return "";
  const x = typeof d === "string" ? new Date(d) : d;
  return `${String(x.getUTCDate()).padStart(2, "0")} ${MONTHS[x.getUTCMonth()]} ${x.getUTCFullYear()}`;
}

/** dd MMM yyyy, HH:mm in India time (for timestamps like the audit log) */
export function fmtDateTime(d: Date): string {
  const x = inIndia(d);
  const hh = String(x.getUTCHours()).padStart(2, "0");
  const mm = String(x.getUTCMinutes()).padStart(2, "0");
  return `${String(x.getUTCDate()).padStart(2, "0")} ${MONTHS[x.getUTCMonth()]} ${x.getUTCFullYear()}, ${hh}:${mm}`;
}

export function monthLabel(d: Date): string {
  return `${MONTHS[d.getUTCMonth()]} ${String(d.getUTCFullYear()).slice(2)}`;
}

export type DateRange = { from: Date; to: Date };

/** default: last 6 months including the current month */
export function defaultRange(today: Date): DateRange {
  return { from: utc(today.getUTCFullYear(), today.getUTCMonth() - 5, 1), to: today };
}

export type PresetKey = "this-month" | "last-month" | "last-3" | "last-6" | "this-year" | "last-year";

export const PRESETS: { key: PresetKey; label: string }[] = [
  { key: "this-month", label: "This month" },
  { key: "last-month", label: "Last month" },
  { key: "last-3", label: "Last 3 months" },
  { key: "last-6", label: "Last 6 months" },
  { key: "this-year", label: "This year" },
  { key: "last-year", label: "Last year" },
];

export function presetRange(key: PresetKey, today: Date): DateRange {
  const y = today.getUTCFullYear();
  const m = today.getUTCMonth();
  switch (key) {
    case "this-month":
      return { from: utc(y, m, 1), to: today };
    case "last-month":
      return { from: utc(y, m - 1, 1), to: utc(y, m, 0) };
    case "last-3":
      return { from: utc(y, m - 2, 1), to: today };
    case "last-6":
      return { from: utc(y, m - 5, 1), to: today };
    case "this-year":
      return { from: utc(y, 0, 1), to: today };
    case "last-year":
      return { from: utc(y - 1, 0, 1), to: utc(y - 1, 11, 31) };
  }
}

export function matchPreset(r: DateRange, today: Date): PresetKey | null {
  for (const p of PRESETS) {
    const pr = presetRange(p.key, today);
    if (toISODate(pr.from) === toISODate(r.from) && toISODate(pr.to) === toISODate(r.to)) return p.key;
  }
  return null;
}

/** list of months (first-of-month dates) between from and to inclusive */
export function monthsBetween(from: Date, to: Date): Date[] {
  const out: Date[] = [];
  let cur = startOfMonth(from);
  const end = startOfMonth(to);
  while (cur.getTime() <= end.getTime() && out.length < 240) {
    out.push(cur);
    cur = addMonths(cur, 1);
  }
  return out;
}

export function rangeDays(r: DateRange): number {
  return daysBetween(r.from, r.to) + 1;
}
