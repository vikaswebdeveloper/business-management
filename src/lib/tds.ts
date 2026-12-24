import { round2 } from "@/lib/gst";

// Income tax deducted (TDS) and collected (TCS) at source. Pure functions only: the payment and entry forms, the
// server actions and the balance queries all use these, so they always agree.
//
// How the party's balance moves:
// - payment received with TDS: the client paid `amount` in cash and deducted `tds` for the government, so the client
//   is settled for amount + tds. The TDS is a receivable from the income tax department (claimed through Form 26AS).
// - payment made with TDS: we paid `amount` and kept `tds` to deposit with the government, so the supplier is settled
//   for amount + tds. The TDS is payable by us to the government.
// - purchase with TDS (194Q): the supplier is owed the bill less the TDS we deduct.
// - sale with TCS: the client owes the bill plus the TCS we collect.

export const TDS_SECTIONS = [
  { value: "194C", label: "194C - Contractors (transport, job work)" },
  { value: "194J", label: "194J - Professional or technical fees" },
  { value: "194H", label: "194H - Commission or brokerage" },
  { value: "194I", label: "194I - Rent" },
  { value: "194Q", label: "194Q - Purchase of goods" },
  { value: "GST51", label: "GST TDS (section 51, government buyers)" },
] as const;

export type TdsSection = (typeof TDS_SECTIONS)[number]["value"];
export const TDS_SECTION_VALUES = TDS_SECTIONS.map((s) => s.value) as readonly TdsSection[];

export const isTdsSection = (v: string | null | undefined): v is TdsSection => !!v && (TDS_SECTION_VALUES as readonly string[]).includes(v);

/** What a payment settles in the party's account: the cash plus the tax deducted at source. */
export const settledBy = (amount: number, tds: number) => round2(amount + tds);

/** What the party owes for a sale (with TCS) or is owed for a purchase (less TDS), freight included for purchases. */
export function billOwed(kind: "sale" | "purchase", doc: { amount: number; freight?: number; tcs?: number; tds?: number }): number {
  if (kind === "sale") return round2(doc.amount + (doc.tcs ?? 0));
  return round2(doc.amount + (doc.freight ?? 0) - (doc.tds ?? 0));
}

// ------------------------------------------------------------------ 194Q

/** 194Q: a buyer with turnover over Rs 10 crore deducts 0.1% on purchases from one supplier above Rs 50 lakh a year. */
export const TDS_194Q_THRESHOLD = 50_00_000;
export const TDS_194Q_RATE = 0.1;

/**
 * Suggested 194Q TDS on one purchase bill: only the part of the year's purchases from this supplier above Rs 50 lakh
 * is taxed. `before` is what was bought from the supplier earlier in the financial year (taxable value, without GST,
 * as TDS is deducted on the value excluding GST when it is shown separately on the bill).
 */
export function suggest194Q(before: number, billTaxable: number, rate = TDS_194Q_RATE, threshold = TDS_194Q_THRESHOLD): number {
  if (billTaxable <= 0 || rate <= 0) return 0;
  const base = Math.min(billTaxable, Math.max(0, before + billTaxable - threshold));
  return round2((base * rate) / 100);
}

/** TDS or TCS at a rate in percent on a base amount. */
export const taxAtRate = (base: number, ratePct: number) => (base > 0 && ratePct > 0 ? round2((base * ratePct) / 100) : 0);

/** A TDS or TCS rate typed in a form: 0 to 20 percent. */
export function validRate(n: number): boolean {
  return Number.isFinite(n) && n >= 0 && n <= 20;
}
