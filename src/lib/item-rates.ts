import { GST_RATES } from "@/lib/gst";

// GST rates change by notification from a date (for example 18% to 12% from 22 September). An item keeps a list of
// rates with the date each starts from; an entry uses the rate in force on its own date, and falls back to the item's
// current rate when no dated rate covers it. Pure functions only.

export type RateFields = { gstRate: number; cessRate: number; cessPerUnit: number };
export type DatedRate = RateFields & { fromDate: Date };

type Dec = string | number | { toString(): string } | null | undefined;
const n = (v: Dec) => {
  const x = Number(v === null || v === undefined ? 0 : String(v));
  return Number.isFinite(x) ? x : 0;
};

/** Numbers from a database row (Decimal fields) or a form. */
export function toDatedRate(r: { fromDate: Date; gstRate: Dec; cessRate: Dec; cessPerUnit: Dec }): DatedRate {
  return { fromDate: r.fromDate, gstRate: n(r.gstRate), cessRate: n(r.cessRate), cessPerUnit: n(r.cessPerUnit) };
}

/** The dated rate in force on `date`: the latest one starting on or before it. Null when none has started yet. */
export function pickRate(rates: DatedRate[], date: Date): DatedRate | null {
  let best: DatedRate | null = null;
  for (const r of rates) {
    if (r.fromDate.getTime() > date.getTime()) continue;
    if (!best || r.fromDate.getTime() > best.fromDate.getTime()) best = r;
  }
  return best;
}

/** The item with its rates replaced by the ones in force on `date` (unchanged when no dated rate applies). */
export function itemOn<I extends { gstRate: Dec; cessRate: Dec; cessPerUnit?: Dec }>(item: I, rates: DatedRate[], date: Date): I {
  const r = pickRate(rates, date);
  if (!r) return item;
  return { ...item, gstRate: String(r.gstRate), cessRate: String(r.cessRate), cessPerUnit: String(r.cessPerUnit) } as I;
}


/** Checks a dated rate typed into the form; returns the reason it cannot be saved, or null. */
export function rateError(r: { gstRate: number; cessRate: number; cessPerUnit: number; fromDate: Date | null }): string | null {
  if (!r.fromDate || Number.isNaN(r.fromDate.getTime())) return "Pick the date the rate starts from";
  if (!(GST_RATES as readonly number[]).includes(r.gstRate)) return `GST rate must be one of ${GST_RATES.join(", ")} percent`;
  if (!Number.isFinite(r.cessRate) || r.cessRate < 0 || r.cessRate > 300) return "Cess percent must be between 0 and 300";
  if (!Number.isFinite(r.cessPerUnit) || r.cessPerUnit < 0 || r.cessPerUnit > 100000) return "Cess per unit must be between 0 and 1,00,000";
  return null;
}
