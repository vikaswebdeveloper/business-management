import type { Ageing, AgeingRow } from "@/lib/queries";

/** Totals of the ageing buckets for a subset of rows (e.g. one location). */
export function ageingTotals(rows: AgeingRow[]): Ageing["totals"] {
  const t = { notDue: 0, d1_30: 0, d31_60: 0, d61_90: 0, d90plus: 0, total: 0 };
  for (const r of rows) {
    t.notDue += r.notDue;
    t.d1_30 += r.d1_30;
    t.d31_60 += r.d31_60;
    t.d61_90 += r.d61_90;
    t.d90plus += r.d90plus;
    t.total += r.total;
  }
  return t;
}
