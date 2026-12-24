import "server-only";
import type { Tx } from "@/lib/action-helpers";
import type { LineInput } from "@/lib/validate";
import { financialYear, formatInvoiceNo, round2, taxBill, type GstScheme } from "@/lib/gst";
import { docContext, gtaModeOf, lineTaxInput, lutAllowed, partyStateCode, type GtaMode } from "@/lib/gst-doc";
import { withCancelled } from "@/lib/tenant";
import { itemsOn } from "@/lib/item-rates-server";

// GST on saved entries. The browser shows the same figures (line-items.tsx), but the server always works the tax
// out again from the item master, the party and the business settings: tax amounts sent by the browser are never used.

/** GST state code of a party: from its GSTIN, its state code, or the name of its state. */
export const stateCodeOf = partyStateCode;

export type BusinessGst = { scheme: GstScheme; state: string | null; roundOff: boolean; invoicePrefix: string; gtaMode: GtaMode };

/** The business's GST settings, with the same defaults as getBusiness(). */
export async function businessGst(tx: Tx): Promise<BusinessGst> {
  const rows = await tx.setting.findMany({ where: { key: { in: ["gstin", "gstScheme", "gstState", "roundOff", "invoicePrefix", "gtaMode"] } } });
  const m = new Map(rows.map((r) => [r.key, r.value]));
  const gstin = (m.get("gstin") ?? "").trim().toUpperCase();
  const raw = m.get("gstScheme");
  const scheme: GstScheme = raw === "REGULAR" || raw === "COMPOSITION" || raw === "UNREGISTERED" ? raw : gstin ? "REGULAR" : "UNREGISTERED";
  const state = m.get("gstState") || (gstin ? gstin.slice(0, 2) : "") || null;
  return { scheme, state, roundOff: m.get("roundOff") !== "false", invoicePrefix: m.get("invoicePrefix") || "INV", gtaMode: gtaModeOf(m.get("gtaMode")) };
}

export type TaxedLine = LineInput & { discountPct: string; hsn: string | null; gstRate: string; cessRate: string; cgst: string; sgst: string; igst: string; cess: string };
export type TaxedHeader = {
  taxable: string;
  cgst: string;
  sgst: string;
  igst: string;
  cess: string;
  roundOff: string;
  placeOfSupply: string | null;
  amount: string;
};

type PartyGst = { gstType: string; gstin: string | null; stateCode: string | null; state: string | null };

export type DocTaxOptions = {
  reverseCharge?: boolean;
  /** export or SEZ supply under LUT: no tax (ignored for other parties and on purchases) */
  lut?: boolean;
  /** the business is a transport business: its freight (service) items on sales follow the GTA mode */
  transport?: boolean;
  /** the entry's date: items use the GST rate in force on it (rate history, src/lib/item-rates.ts) */
  date?: Date;
  /** state of the GSTIN (branch) the entry belongs to, instead of the business's main state (src/lib/branches.ts) */
  branchState?: string | null;
};

const fix = (n: number) => round2(n).toFixed(2);

/**
 * Tax for a sale or purchase (or a return of one).
 * - sale: the business charges GST when it is on the regular scheme. Supply to another state, an SEZ or abroad is IGST.
 * - purchase: the supplier charges GST when it is a regular (or SEZ) dealer. Under reverse charge the business pays the
 *   tax to the government instead, so the supplier is owed only the taxable value.
 * - reverse charge on a sale (GTA freight to a registered client): the tax figures are kept for the returns, but the
 *   client is billed the taxable value and pays the tax to the government itself.
 * - LUT: an export or SEZ supply without tax; the lines keep their GST rate for the returns but carry no tax.
 */
export async function computeDocTax(
  tx: Tx,
  input: { lines: LineInput[]; party: PartyGst; side: "sale" | "purchase"; placeOfSupply: string | null } & DocTaxOptions,
): Promise<{ lines: TaxedLine[]; header: TaxedHeader; lut: boolean }> {
  const main = await businessGst(tx);
  const biz = input.branchState ? { ...main, state: input.branchState } : main;
  const items = await itemsOn(tx, await tx.item.findMany({ where: { id: { in: input.lines.map((l) => l.itemId) } } }), input.date);
  const byId = new Map(items.map((i) => [i.id, i]));
  const ctx = docContext({ side: input.side, business: biz, party: input.party, placeOfSupply: input.placeOfSupply, reverseCharge: input.reverseCharge });
  const gta = input.side === "sale" && input.transport ? biz.gtaMode : null;
  const lut = !!input.lut && input.side === "sale" && lutAllowed(input.party);
  const taxInputs = input.lines.map((l) => lineTaxInput(l, byId.get(l.itemId), gta));

  const bill = taxBill(taxInputs, { ...ctx, roundOff: biz.roundOff, lut });

  const lines: TaxedLine[] = input.lines.map((l, i) => {
    const it = byId.get(l.itemId);
    const t = bill.lines[i];
    const ti = taxInputs[i];
    const taxed = bill.chargesTax && ti.taxability === "TAXABLE";
    return {
      ...l,
      discountPct: String(ti.discountPct ?? 0),
      amount: fix(t.taxable),
      hsn: it?.hsn ?? null,
      gstRate: taxed ? String(ti.gstRate) : "0",
      cessRate: taxed && !lut ? String(ti.cessRate ?? 0) : "0",
      cgst: fix(t.cgst),
      sgst: fix(t.sgst),
      igst: fix(t.igst),
      cess: fix(t.cess),
    };
  });

  // reverse charge: the tax goes to the government, the other party is owed (or owes) the taxable value only
  const owed = bill.payable;
  const roundOff = bill.payableRoundOff;
  return {
    lut,
    lines,
    header: {
      taxable: fix(bill.taxable),
      cgst: fix(bill.cgst),
      sgst: fix(bill.sgst),
      igst: fix(bill.igst),
      cess: fix(bill.cess),
      roundOff: fix(roundOff),
      placeOfSupply: ctx.placeOfSupply,
      amount: fix(owed),
    },
  };
}

/** The next free number after the existing ones that start with `base` (e.g. "INV/26-27/"). */
export function nextSeq(existing: (string | null)[], base: string): number {
  let max = 0;
  for (const no of existing) {
    if (!no || !no.startsWith(base)) continue;
    const n = Number.parseInt(no.slice(base.length), 10);
    if (Number.isFinite(n) && n > max) max = n;
  }
  return max + 1;
}

/** "INV/26-27/" for prefix INV in 2026-27: the part of the number before the running count. */
export function docBase(prefix: string, date: Date): string {
  return formatInvoiceNo(prefix, financialYear(date), 1).replace(/\d+$/, "");
}

/**
 * Next tax invoice, credit note or debit note number for the business, per financial year. A transaction-level lock
 * per business and kind makes two saves at the same moment take turns, so no number is given out twice.
 */
export async function nextDocNo(tx: Tx, kind: "invoice" | "credit" | "debit", businessId: number, date: Date, prefix = "INV"): Promise<string> {
  const lockKind = kind === "invoice" ? 1 : kind === "credit" ? 2 : 3;
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(${businessId}::int, ${lockKind}::int)`;
  const base = docBase(kind === "invoice" ? prefix : kind === "credit" ? "CN" : "DN", date);
  const existing =
    kind === "invoice"
      ? (await tx.outgoing.findMany({ where: withCancelled({ invoiceNo: { startsWith: base } }), select: { invoiceNo: true } })).map((r) => r.invoiceNo)
      : (await tx.returnDoc.findMany({ where: { noteNo: { startsWith: base } }, select: { noteNo: true } })).map((r) => r.noteNo);
  return `${base}${String(nextSeq(existing, base)).padStart(4, "0")}`;
}

/** GST inside an expense bill whose amount includes the tax. */
export function expenseTax(amount: number, gstRate: number, interState: boolean): { taxable: string; cgst: string; sgst: string; igst: string } {
  const taxable = round2(amount / (1 + gstRate / 100));
  const tax = round2(amount - taxable);
  if (interState) return { taxable: fix(taxable), cgst: "0.00", sgst: "0.00", igst: fix(tax) };
  const cgst = round2(tax / 2);
  return { taxable: fix(taxable), cgst: fix(cgst), sgst: fix(tax - cgst), igst: "0.00" };
}
