import { addTax, ZERO, type GstDoc, type Tax } from "@/lib/gst-math";
import type { StockItem, StockValuation } from "@/lib/report-math";
import type { DateRange } from "@/lib/dates";

// Tally-style reports (day book, stock summary, registers, GST rate-wise summary). Pure functions only: the
// database work is in src/lib/reports-server.ts. Every figure is built from the same records and valuation as the
// P&L and the GST returns, so the reports agree with them for the same dates.

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100 + 0;

// ------------------------------------------------------------------ the reports

export const REPORTS = [
  { key: "day-book", title: "Day book", description: "Every voucher of the period in date order: sales, purchases, notes, receipts, payments, expenses, salaries and journals." },
  { key: "stock-summary", title: "Stock summary", description: "Opening, inward, outward and closing quantity and value of every item, at moving average cost." },
  { key: "outstanding", title: "Outstanding", description: "What clients owe you and what you owe suppliers, bill by bill and by age." },
  { key: "sales-register", title: "Sales register", description: "Sales less credit notes, item by item or party by party, with tax." },
  { key: "purchase-register", title: "Purchase register", description: "Purchases less debit notes, item by item or party by party, with tax." },
  { key: "gst-rates", title: "GST rate-wise summary", description: "Taxable value and tax at each GST rate, for sales and for purchases." },
] as const;

export type ReportKey = (typeof REPORTS)[number]["key"];
export const isReportKey = (k: string): k is ReportKey => REPORTS.some((r) => r.key === k);
export const reportOf = (k: ReportKey) => REPORTS.find((r) => r.key === k)!;

// ------------------------------------------------------------------ day book

export type VoucherType = "Sale" | "Purchase" | "Credit note" | "Debit note" | "Receipt" | "Payment" | "Expense" | "Salary" | "Journal";

export type Voucher = {
  key: string;
  date: Date;
  type: VoucherType;
  no: string;
  party: string;
  details: string;
  amount: number;
  /** a page that shows the voucher, when there is one */
  href?: string | null;
  /** order inside a day: when it was entered */
  sort: number;
};

/** Vouchers in date order (entry order inside a day), and the total of each voucher type. */
export function dayBook(vouchers: Voucher[]): { rows: Voucher[]; byType: { type: VoucherType; count: number; amount: number }[] } {
  const rows = [...vouchers].sort((a, b) => a.date.getTime() - b.date.getTime() || a.sort - b.sort || a.key.localeCompare(b.key));
  const m = new Map<VoucherType, { type: VoucherType; count: number; amount: number }>();
  for (const v of rows) {
    const t = m.get(v.type) ?? { type: v.type, count: 0, amount: 0 };
    t.count += 1;
    t.amount = r2(t.amount + v.amount);
    m.set(v.type, t);
  }
  return { rows, byType: [...m.values()] };
}

// ------------------------------------------------------------------ stock summary

export type StockSummaryItem = StockItem & { name: string; unit: string };

export type StockSummaryRow = {
  id: number;
  name: string;
  unit: string;
  openingQty: number;
  openingValue: number;
  inQty: number;
  inValue: number;
  outQty: number;
  outValue: number;
  closingQty: number;
  closingValue: number;
};

// what each movement does to the quantity in stock (adjustments carry their own sign)
const QTY_SIGN = { PURCHASE: 1, PURCHASE_RETURN: -1, SALE: -1, CLIENT_RETURN: 1, ADJUST: 1 } as const;

/**
 * Stock summary for a period, from the moving average valuation (src/lib/report-math.ts valueStock). Inward: goods
 * bought, returned by clients and found; outward: goods sold, returned to suppliers, damaged or missing. Closing value
 * adds up to the closing stock of the P&L for the same period.
 */
export function stockSummary(items: StockSummaryItem[], v: StockValuation, r: DateRange): StockSummaryRow[] {
  const from = r.from.getTime();
  const to = r.to.getTime();
  const rows = new Map<number, StockSummaryRow>();
  for (const it of items) {
    if (it.isService) continue;
    const qty = it.openingQty;
    // the same starting value as the valuation
    const value = qty > 0 ? (it.openingValue > 0 ? it.openingValue : qty * it.fallback) : 0;
    rows.set(it.itemId, { id: it.itemId, name: it.name, unit: it.unit, openingQty: qty, openingValue: value, inQty: 0, inValue: 0, outQty: 0, outValue: 0, closingQty: 0, closingValue: 0 });
  }
  for (const e of v.valued) {
    const t = e.date.getTime();
    if (t > to) break;
    const row = rows.get(e.itemId);
    if (!row) continue;
    const q = QTY_SIGN[e.kind] * e.qty;
    if (t < from) {
      row.openingQty += q;
      row.openingValue += e.delta;
    } else if (q > 0 || (q === 0 && e.delta > 0)) {
      row.inQty += q;
      row.inValue += e.delta;
    } else {
      row.outQty -= q;
      row.outValue -= e.delta;
    }
  }
  return [...rows.values()]
    .map((x) => {
      const openingQty = r2(x.openingQty);
      const openingValue = r2(x.openingValue);
      const inQty = r2(x.inQty);
      const inValue = r2(x.inValue);
      const outQty = r2(x.outQty);
      const outValue = r2(x.outValue);
      return {
        ...x,
        openingQty,
        openingValue,
        inQty,
        inValue,
        outQty,
        outValue,
        closingQty: r2(openingQty + inQty - outQty),
        closingValue: r2(openingValue + inValue - outValue),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function stockSummaryTotals(rows: StockSummaryRow[]) {
  const t = { openingValue: 0, inValue: 0, outValue: 0, closingValue: 0 };
  for (const x of rows) {
    t.openingValue += x.openingValue;
    t.inValue += x.inValue;
    t.outValue += x.outValue;
    t.closingValue += x.closingValue;
  }
  return { openingValue: r2(t.openingValue), inValue: r2(t.inValue), outValue: r2(t.outValue), closingValue: r2(t.closingValue) };
}

// ------------------------------------------------------------------ sales and purchase registers

/** One line of a sale, purchase or note. sign -1: a credit note (sales) or debit note (purchases) takes it off. */
export type RegisterLine = {
  partyId: number;
  partyName: string;
  itemId: number;
  itemName: string;
  unit: string;
  qty: number;
  taxable: number;
  tax: number;
  sign: 1 | -1;
};

export type RegisterRow = { id: number; name: string; unit: string | null; qty: number; taxable: number; tax: number; total: number };

/** Lines grouped by item or by party: quantity, taxable value, tax and total, notes taken off. Biggest first. */
export function register(lines: RegisterLine[], by: "item" | "party"): RegisterRow[] {
  const m = new Map<number, RegisterRow>();
  for (const l of lines) {
    const id = by === "item" ? l.itemId : l.partyId;
    const row = m.get(id) ?? { id, name: by === "item" ? l.itemName : l.partyName, unit: by === "item" ? l.unit : null, qty: 0, taxable: 0, tax: 0, total: 0 };
    row.qty = r2(row.qty + l.sign * l.qty);
    row.taxable = r2(row.taxable + l.sign * l.taxable);
    row.tax = r2(row.tax + l.sign * l.tax);
    row.total = r2(row.taxable + row.tax);
    m.set(id, row);
  }
  return [...m.values()].sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
}

export function registerTotals(rows: RegisterRow[]) {
  let taxable = 0;
  let tax = 0;
  for (const x of rows) {
    taxable += x.taxable;
    tax += x.tax;
  }
  return { taxable: r2(taxable), tax: r2(tax), total: r2(taxable + tax) };
}

// ------------------------------------------------------------------ GST rate-wise summary

export type RateRow = Tax & { key: string; label: string; rate: number | null; tax: number; total: number };

const TAXABILITY_LABEL: Record<string, string> = { EXEMPT: "Exempt", NIL: "Nil rated", NON_GST: "Non-GST" };

/**
 * Taxable value and tax by GST rate over documents (lines of taxed supplies by rate; exempt, nil rated and non-GST
 * supplies on rows of their own). sign -1 takes a credit or debit note off. Sales less credit notes add up to the
 * net totals of GSTR-1 for the same period.
 */
export function rateWise(docs: { doc: GstDoc; sign: 1 | -1 }[]): RateRow[] {
  const m = new Map<string, RateRow>();
  for (const { doc, sign } of docs) {
    for (const l of doc.lines) {
      const special = l.taxability !== "TAXABLE" ? l.taxability : null;
      const key = special ?? `r${l.rate}`;
      const prev = m.get(key) ?? { key, label: special ? (TAXABILITY_LABEL[special] ?? special) : `GST ${l.rate}%`, rate: special ? null : l.rate, ...ZERO, tax: 0, total: 0 };
      const t = addTax(prev, l, sign);
      const tax = r2(t.iamt + t.camt + t.samt + t.csamt);
      m.set(key, { ...prev, ...t, tax, total: r2(t.txval + tax) });
    }
  }
  return [...m.values()].sort((a, b) => (a.rate ?? 1000) - (b.rate ?? 1000) || a.label.localeCompare(b.label));
}

export function rateTotals(rows: RateRow[]): Tax & { tax: number; total: number } {
  let t: Tax = ZERO;
  for (const x of rows) t = addTax(t, x);
  const tax = r2(t.iamt + t.camt + t.samt + t.csamt);
  return { ...t, tax, total: r2(t.txval + tax) };
}
