import { addDays, daysBetween, monthLabel, monthsBetween, startOfMonth, utc, type DateRange } from "./dates";
import { fromPaise, toPaise } from "./money";

/** same number of days right before the range */
export function previousRange(r: DateRange): DateRange {
  const days = daysBetween(r.from, r.to) + 1;
  const to = addDays(r.from, -1);
  const from = addDays(to, -(days - 1));
  return { from, to };
}

/** null when there is nothing to compare with */
export function pctChange(now: number, before: number): number | null {
  if (!before) return null;
  return ((now - before) / Math.abs(before)) * 100;
}

export type Slice = { name: string; value: number };

/** keep the biggest (max-1) slices and fold the rest into "Other" */
export function foldToOther<T extends Slice>(rows: T[], max = 6): Slice[] {
  const sorted = [...rows].sort((a, b) => b.value - a.value);
  if (sorted.length <= max) return sorted;
  const keep = sorted.slice(0, max - 1);
  const other = sorted.slice(max - 1).reduce((s, r) => s + r.value, 0);
  return [...keep, { name: "Other", value: other }];
}

export type DatedValue = { date: Date; amount: number; group?: string };

/**
 * One row per month in the range. With groups, the biggest `maxGroups` groups are kept and the rest become "Other".
 */
export function monthlyBy(
  rows: DatedValue[],
  from: Date,
  to: Date,
  maxGroups = 4,
): { data: Record<string, string | number>[]; groups: string[] } {
  const months = monthsBetween(from, to);
  const totals = new Map<string, number>();
  for (const r of rows) {
    const g = r.group ?? "Total";
    totals.set(g, (totals.get(g) ?? 0) + r.amount);
  }
  let groups = [...totals.entries()].sort((a, b) => b[1] - a[1]).map(([g]) => g);
  let fold = false;
  if (groups.length > maxGroups) {
    groups = groups.slice(0, maxGroups - 1);
    fold = true;
  }
  const keep = new Set(groups);
  const all = fold ? [...groups, "Other"] : groups.length ? groups : ["Total"];
  const index = new Map(months.map((m, i) => [m.getTime(), i]));
  const data = months.map((m) => {
    const row: Record<string, string | number> = { month: monthLabel(m) };
    for (const g of all) row[g] = 0;
    return row;
  });
  for (const r of rows) {
    const i = index.get(startOfMonth(r.date).getTime());
    if (i === undefined) continue;
    const g0 = r.group ?? "Total";
    const g = keep.has(g0) || !fold ? g0 : "Other";
    data[i][g] = (data[i][g] as number) + r.amount;
  }
  return { data, groups: all };
}

export function monthKey(d: Date): number {
  return startOfMonth(d).getTime();
}

export { utc };

// ---------------------------------------------------------------- ageing

export type AgeBuckets = {
  notDue: number;
  d1_30: number;
  d31_60: number;
  d61_90: number;
  d90plus: number;
  total: number;
  advance: number;
  oldestOverdueDays: number;
};

/**
 * All credits pay off the OLDEST bills first (FIFO). Each bill's unpaid remainder is aged by
 * (days since bill date - credit days). Works in paise so there is no rounding drift.
 */
export function ageBills(
  bills: { date: Date; amount: number }[],
  credits: number,
  creditDays: number,
  asOf: Date,
): AgeBuckets {
  const sorted = [...bills].sort((a, b) => a.date.getTime() - b.date.getTime());
  let credit = toPaise(credits);
  const b = { notDue: 0, d1_30: 0, d31_60: 0, d61_90: 0, d90plus: 0 };
  let oldest = 0;
  for (const bill of sorted) {
    let amt = toPaise(bill.amount);
    if (amt <= 0) {
      credit += -amt;
      continue;
    }
    const used = Math.min(credit, amt);
    credit -= used;
    amt -= used;
    if (amt <= 0) continue;
    const overdue = daysBetween(bill.date, asOf) - creditDays;
    if (overdue <= 0) b.notDue += amt;
    else {
      if (overdue <= 30) b.d1_30 += amt;
      else if (overdue <= 60) b.d31_60 += amt;
      else if (overdue <= 90) b.d61_90 += amt;
      else b.d90plus += amt;
      oldest = Math.max(oldest, overdue);
    }
  }
  const total = b.notDue + b.d1_30 + b.d31_60 + b.d61_90 + b.d90plus;
  const n = (p: number) => Number(fromPaise(p));
  return {
    notDue: n(b.notDue),
    d1_30: n(b.d1_30),
    d31_60: n(b.d31_60),
    d61_90: n(b.d61_90),
    d90plus: n(b.d90plus),
    total: n(total),
    advance: n(credit),
    oldestOverdueDays: oldest,
  };
}

// ------------------------------------------------------------------ cost of goods sold

export type CostBasis = { itemId: number; fallback: number };
export type Bought = { itemId: number; qty: number; amount: number };

/**
 * Weighted average purchase cost of each item: everything paid for it divided by everything bought.
 * An item that was never bought uses its purchase price from the price list (`fallback`).
 */
export function averageCosts(items: CostBasis[], bought: Bought[]): Map<number, number> {
  const b = new Map(bought.map((x) => [x.itemId, x]));
  const out = new Map<number, number>();
  for (const it of items) {
    const row = b.get(it.itemId);
    out.set(it.itemId, row && row.qty > 0 ? row.amount / row.qty : it.fallback);
  }
  return out;
}

export type QtyMoves = {
  /** quantity sold to clients */
  sold: { itemId: number; qty: number }[];
  /** quantity clients sent back (goes back into stock, so it was not really sold) */
  returnedByClients: { itemId: number; qty: number }[];
  /** stock adjustments, signed: damage and shortage are negative, excess found is positive */
  adjusted: { itemId: number; qty: number }[];
};

/**
 * Cost of goods sold and stock loss, valued at average purchase cost.
 *  - cogs: what the goods that left through sales cost to buy (less what clients returned)
 *  - stockLoss: what damaged or missing goods cost, less extra goods found (negative = gain)
 * Rounded to paise.
 */
export function costOfSales(cost: Map<number, number>, m: QtyMoves): { cogs: number; stockLoss: number } {
  const at = (id: number) => cost.get(id) ?? 0;
  let cogs = 0;
  for (const s of m.sold) cogs += s.qty * at(s.itemId);
  for (const r of m.returnedByClients) cogs -= r.qty * at(r.itemId);
  let stockLoss = 0;
  for (const a of m.adjusted) stockLoss -= a.qty * at(a.itemId);
  const r2 = (n: number) => Math.round(n * 100) / 100 + 0;
  return { cogs: r2(cogs), stockLoss: r2(stockLoss) };
}

/**
 * An expense as a cost. With input tax credit the GST on the bill is claimed back, so only the taxable value is a
 * cost; without it the whole bill is.
 */
export function expenseCost(e: { itcEligible: boolean; amount: unknown; taxable: unknown }): number {
  return e.itcEligible ? Number(e.taxable ?? 0) : Number(e.amount ?? 0);
}
