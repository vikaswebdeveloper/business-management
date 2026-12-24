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
  /** date of the oldest bill not yet fully paid (null when nothing is due) */
  oldestUnpaid?: Date | null;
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
  let oldestUnpaid: Date | null = null;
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
    oldestUnpaid ??= bill.date;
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
    oldestUnpaid,
  };
}

// ------------------------------------------------------------------ stock valuation and cost of goods sold

/** An item as the stock valuation needs it. */
export type StockItem = {
  itemId: number;
  /** stock and its cost before the first entry; never profit */
  openingQty: number;
  openingValue: number;
  /** cost per unit used until the item is first bought: its purchase price without GST */
  fallback: number;
  /** services have no stock and no cost of goods sold */
  isService?: boolean;
};

/**
 * Every stock movement. Purchases and returns to suppliers carry their cost (value); every other movement is valued
 * at the moving average cost at that moment.
 *  - PURCHASE: goods bought (value: the taxable value, plus GST that cannot be claimed back)
 *  - PURCHASE_RETURN: goods sent back to a supplier (value: what the supplier credits, without GST)
 *  - SALE: goods sold
 *  - CLIENT_RETURN: goods a client sent back
 *  - ADJUST: signed stock adjustment (damage and shortage negative, excess found positive)
 */
export type StockEvent =
  | { kind: "PURCHASE" | "PURCHASE_RETURN"; itemId: number; date: Date; qty: number; value: number; seq?: number }
  | { kind: "SALE" | "CLIENT_RETURN" | "ADJUST"; itemId: number; date: Date; qty: number; seq?: number };

/** A movement with what it did to the value of stock (signed: positive adds value). */
export type ValuedEvent = { kind: StockEvent["kind"]; itemId: number; date: Date; qty: number; delta: number };

export type ItemState = { qty: number; value: number; avg: number };

export type StockValuation = {
  /** value of all opening stock */
  base: number;
  /** every movement in date order, with its effect on stock value */
  valued: ValuedEvent[];
  /** stock of every item after the last movement */
  final: Map<number, ItemState>;
};

// within one day goods come in before they go out, so a sale on the day of the purchase uses the new cost
const DAY_ORDER: Record<StockEvent["kind"], number> = { PURCHASE: 0, PURCHASE_RETURN: 1, CLIENT_RETURN: 2, ADJUST: 3, SALE: 4 };

/**
 * Moving weighted average cost, in date order. The cost of every movement depends only on what happened before it,
 * so the figures of a closed month never change when later purchases are entered, and months add up to the period.
 * Stock value always balances: closing = opening + purchases - cost of goods sold - stock lost.
 */
export function valueStock(items: StockItem[], events: StockEvent[]): StockValuation {
  const state = new Map<number, ItemState>();
  let base = 0;
  for (const it of items) {
    if (it.isService) continue;
    const qty = it.openingQty;
    // opening stock without a value is valued at the purchase price
    const value = qty > 0 ? (it.openingValue > 0 ? it.openingValue : qty * it.fallback) : 0;
    state.set(it.itemId, { qty, value, avg: qty > 0 ? value / qty : it.fallback });
    base += value;
  }
  const sorted = events
    .filter((e) => state.has(e.itemId))
    .map((e, i) => ({ e, i }))
    .sort((a, b) => a.e.date.getTime() - b.e.date.getTime() || DAY_ORDER[a.e.kind] - DAY_ORDER[b.e.kind] || (a.e.seq ?? 0) - (b.e.seq ?? 0) || a.i - b.i)
    .map((x) => x.e);
  const valued: ValuedEvent[] = [];
  for (const e of sorted) {
    const st = state.get(e.itemId)!;
    let delta: number;
    switch (e.kind) {
      case "PURCHASE":
        delta = e.value;
        st.qty += e.qty;
        break;
      case "PURCHASE_RETURN":
        delta = -e.value;
        st.qty -= e.qty;
        break;
      case "SALE":
        delta = -e.qty * st.avg;
        st.qty -= e.qty;
        break;
      case "CLIENT_RETURN":
      case "ADJUST":
        delta = e.qty * st.avg;
        st.qty += e.qty;
        break;
    }
    st.value += delta;
    // the average only changes while there is stock; selling more than is on hand keeps the last cost
    if (st.qty > 1e-9) st.avg = st.value / st.qty;
    valued.push({ kind: e.kind, itemId: e.itemId, date: e.date, qty: e.qty, delta });
  }
  return { base, valued, final: state };
}

export type StockFigures = {
  /** value of stock at the start of the period */
  openingStock: number;
  /** goods bought in the period at cost, less returns to suppliers */
  purchases: number;
  /** what the goods sold in the period cost (less goods clients sent back) */
  cogs: number;
  /** cost of damaged or missing stock, less extra stock found (negative = gain) */
  stockLoss: number;
  /** value of stock at the end of the period */
  closingStock: number;
};

const r2 = (n: number) => Math.round(n * 100) / 100 + 0;

/** Trading figures for a period from a stock valuation, rounded to paise. */
export function stockFigures(v: StockValuation, r: { from: Date; to: Date }): StockFigures {
  const from = r.from.getTime();
  const to = r.to.getTime();
  let opening = v.base;
  let purchases = 0;
  let cogs = 0;
  let stockLoss = 0;
  for (const e of v.valued) {
    const t = e.date.getTime();
    if (t > to) break;
    if (t < from) {
      opening += e.delta;
      continue;
    }
    if (e.kind === "PURCHASE" || e.kind === "PURCHASE_RETURN") purchases += e.delta;
    else if (e.kind === "ADJUST") stockLoss -= e.delta;
    else cogs -= e.delta;
  }
  const f = { openingStock: r2(opening), purchases: r2(purchases), cogs: r2(cogs), stockLoss: r2(stockLoss) };
  // closing stock from the rounded figures, so the printed trading account always balances to the paisa
  return { ...f, closingStock: r2(f.openingStock + f.purchases - f.cogs - f.stockLoss) };
}

/** Purchase price without GST, for valuing an item before it is first bought. */
export function costWithoutTax(it: { purchaseRate: number; gstRate: number; cessRate: number; rateIncludesTax: boolean; taxability?: string }): number {
  if (!it.rateIncludesTax || (it.taxability ?? "TAXABLE") !== "TAXABLE") return it.purchaseRate;
  const pct = it.gstRate + it.cessRate;
  return pct > 0 ? it.purchaseRate / (1 + pct / 100) : it.purchaseRate;
}

/**
 * Round-off as income (positive) or expense (negative). Bills are rounded to whole rupees; the party owes the rounded
 * amount, so the difference is income on sales and supplier credits, and an expense on purchases and client credits.
 */
export function netRoundOff(x: { sales: number; purchases: number; clientNotes: number; supplierNotes: number }): number {
  return r2(x.sales - x.purchases - x.clientNotes + x.supplierNotes);
}

/**
 * An expense as a cost. With input tax credit the GST on the bill is claimed back, so only the taxable value is a
 * cost; without it the whole bill is.
 */
export function expenseCost(e: { itcEligible: boolean; amount: unknown; taxable: unknown }): number {
  return e.itcEligible ? Number(e.taxable ?? 0) : Number(e.amount ?? 0);
}
