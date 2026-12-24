import "server-only";
import { cache } from "react";
import { db } from "@/lib/db";
import { num } from "@/lib/queries";
import { round2 } from "@/lib/gst";
import { buildGstr9, buildGstr9c, type Gstr9, type Gstr9cRow, type YearData } from "@/lib/gst-annual";
import { buildAmendments, type AmendedDoc, type Amendments } from "@/lib/gst-amend";
import { monthCode } from "@/lib/gst-filing";
import { billStatus, splitByHeads, type Bill, type BillStatus, type ItcAdjustments } from "@/lib/gst-itc";
import { addTax, ZERO, type Tax } from "@/lib/gst-math";
import { gstContext, LINE_INCLUDE, loadGst, PARTY_SELECT, saleExtra, toDoc } from "@/lib/gst-reports";

// Loads the data for the filing register, amendments, ITC rules and annual returns of the active business.
// Every query goes through the scoped `db`.

type Range = { from: Date; to: Date };
const DAY = 86400000;

/** Invoices and credit notes amended during the period (their GSTR-1 was already filed when they were edited). */
export const loadAmendments = cache(async (fromIso: string, toIso: string): Promise<Amendments> => {
  const from = new Date(fromIso);
  const to = new Date(new Date(toIso).getTime() + DAY - 1);
  const { sellerState } = await gstContext();
  const where = { amendedAt: { gte: from, lte: to } };
  const [out, rets] = await Promise.all([
    db.outgoing.findMany({ where, orderBy: [{ date: "asc" }, { id: "asc" }], include: { party: { select: PARTY_SELECT }, lines: { include: LINE_INCLUDE } } }),
    db.returnDoc.findMany({ where: { ...where, direction: "FROM_CLIENT" }, orderBy: [{ date: "asc" }, { id: "asc" }], include: { party: { select: PARTY_SELECT }, lines: { include: LINE_INCLUDE } } }),
  ]);
  const sales: AmendedDoc[] = out.map((o) => {
    const no = o.invoiceNo || o.challanNo || `#${o.id}`;
    return { ...toDoc(o, "SALE", no, sellerState, saleExtra(o)), origNo: o.originalInvoiceNo || no, origDate: o.originalInvoiceDate ?? o.date };
  });
  const notes: AmendedDoc[] = rets.map((r) => {
    const no = r.noteNo || `CN-${r.id}`;
    return { ...toDoc(r, "CREDIT_NOTE", no, sellerState), origNo: r.originalNoteNo || no, origDate: r.originalNoteDate ?? r.date };
  });
  return buildAmendments(sales, notes, sellerState);
});

export function amendmentsFor(range: Range) {
  return loadAmendments(range.from.toISOString(), range.to.toISOString());
}

/** Setting key holding the rule 42 and 43 reversal recorded for a month. */
export const rule42Key = (month: string) => `gstRule42:${month}`;

function parseHeads(v: string | null | undefined): Tax {
  try {
    const o = JSON.parse(v ?? "") as Partial<Tax>;
    return { txval: 0, iamt: round2(num(o.iamt)), camt: round2(num(o.camt)), samt: round2(num(o.samt)), csamt: round2(num(o.csamt)) };
  } catch {
    return { ...ZERO };
  }
}

/** Months (as period codes) in a range of whole months. */
function monthsIn(r: Range): string[] {
  const out: string[] = [];
  for (let d = new Date(Date.UTC(r.from.getUTCFullYear(), r.from.getUTCMonth(), 1)); d <= r.to; d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1))) out.push(monthCode(d));
  return out;
}

/**
 * Reversals and reclaims recorded for the period. Incoming.itcReversed > 0 is credit reversed on itcReversedAt for a
 * supplier not paid in 180 days; < 0 is that credit reclaimed on itcReversedAt after paying.
 */
export const loadItcAdjustments = cache(async (fromIso: string, toIso: string): Promise<ItcAdjustments> => {
  const r = { from: new Date(fromIso), to: new Date(toIso) };
  const [settings, bills] = await Promise.all([
    db.setting.findMany({ where: { key: { in: monthsIn(r).map(rule42Key) } }, select: { value: true } }),
    db.incoming.findMany({ where: { itcReversedAt: { gte: r.from, lte: r.to }, NOT: { itcReversed: 0 } }, select: { itcReversed: true, igst: true, cgst: true, sgst: true, cess: true } }),
  ]);
  let rule42 = { ...ZERO };
  for (const s of settings) rule42 = addTax(rule42, parseHeads(s.value));
  let rule37 = { ...ZERO };
  let reclaimed = { ...ZERO };
  for (const b of bills) {
    const tax: Tax = { txval: 0, iamt: num(b.igst), camt: num(b.cgst), samt: num(b.sgst), csamt: num(b.cess) };
    const v = num(b.itcReversed);
    if (v > 0) rule37 = addTax(rule37, splitByHeads(v, tax));
    else reclaimed = addTax(reclaimed, splitByHeads(-v, tax));
  }
  return { rule42, rule37, reclaimed };
});

export function itcAdjustments(range: Range) {
  return loadItcAdjustments(range.from.toISOString(), range.to.toISOString());
}

/** The recorded rule 42 and 43 reversal of each month in the range. */
export async function rule42Recorded(range: Range): Promise<Tax> {
  return (await itcAdjustments(range)).rule42;
}

/**
 * Purchase bills with input tax credit, settled against supplier payments oldest first, as of `today`. Reverse charge
 * bills and bills without credit (blocked, unregistered suppliers) are left out: rule 37 does not apply to them.
 */
export async function itcBills(today: Date): Promise<BillStatus[]> {
  const [bills, payments, notes, parties] = await Promise.all([
    db.incoming.findMany({
      where: { reverseCharge: false, itcEligible: true },
      select: { id: true, date: true, partyId: true, amount: true, tds: true, billNo: true, igst: true, cgst: true, sgst: true, cess: true, itcReversed: true, itcReversedAt: true, party: { select: { name: true } } },
      orderBy: [{ date: "asc" }, { id: "asc" }],
    }),
    db.payment.groupBy({ by: ["partyId"], where: { direction: "OUT", NOT: { chequeStatus: "BOUNCED" } }, _sum: { amount: true, tds: true } }),
    db.returnDoc.groupBy({ by: ["partyId"], where: { direction: "TO_SUPPLIER" }, _sum: { amount: true } }),
    db.party.findMany({ where: { type: "SUPPLIER" }, select: { id: true, openingBalance: true } }),
  ]);
  // the payments of a supplier settle all their bills, including those without credit, so those count as bills too
  const allBills = await db.incoming.findMany({ where: { OR: [{ reverseCharge: true }, { itcEligible: false }] }, select: { id: true, date: true, partyId: true, amount: true, tds: true } });
  const paid = new Map<number, number>();
  for (const p of payments) paid.set(p.partyId, round2((paid.get(p.partyId) ?? 0) + num(p._sum.amount) + num(p._sum.tds)));
  for (const n of notes) paid.set(n.partyId, round2((paid.get(n.partyId) ?? 0) + num(n._sum.amount)));
  const opening = new Map(parties.map((p) => [p.id, num(p.openingBalance)]));
  const list: Bill[] = [
    ...bills.map((b) => ({
      id: b.id,
      partyId: b.partyId,
      date: b.date,
      amount: round2(num(b.amount) - num(b.tds)),
      tax: { txval: 0, iamt: num(b.igst), camt: num(b.cgst), samt: num(b.sgst), csamt: num(b.cess) },
      itcReversed: num(b.itcReversed),
      itcReversedAt: b.itcReversedAt,
      no: b.billNo || `#${b.id}`,
      partyName: b.party.name,
    })),
    ...allBills.map((b) => ({ id: -b.id, partyId: b.partyId, date: b.date, amount: round2(num(b.amount) - num(b.tds)), tax: { ...ZERO }, itcReversed: 0, itcReversedAt: null, no: "", partyName: "" })),
  ];
  return billStatus(list, paid, opening, today).filter((b) => b.id > 0);
}

export type YearReport = { data: YearData; g9: Gstr9; g9c: Gstr9cRow[] };

/** The whole financial year ("2026-27") for GSTR-9 and 9C. */
export const loadYear = cache(async (fy: string): Promise<YearReport> => {
  const y = Number(fy.slice(0, 4));
  const range = { from: new Date(Date.UTC(y, 3, 1)), to: new Date(Date.UTC(y + 1, 2, 31)) };
  const { sellerState } = await gstContext();
  const [data, adjustments, filings] = await Promise.all([
    loadGst(range),
    itcAdjustments(range),
    db.gstFiling.findMany({ where: { returnType: { in: ["GSTR1", "GSTR3B", "IFF", "CMP08"] } }, select: { period: true, interest: true, lateFee: true } }),
  ]);
  const inYear = filings.filter((f) => periodInRange(f.period, range));
  const g9 = buildGstr9(data, sellerState, y, {
    adjustments,
    interest: inYear.reduce((s, f) => s + num(f.interest), 0),
    lateFee: inYear.reduce((s, f) => s + num(f.lateFee), 0),
  });
  return { data, g9, g9c: buildGstr9c(data, g9) };
});

function periodInRange(code: string, r: Range): boolean {
  const m = /^(\d{4})-(\d{2})$/.exec(code);
  if (m) {
    const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, 1));
    return d >= r.from && d <= r.to;
  }
  return code.startsWith(`FY${r.from.getUTCFullYear()}-`);
}

/** The filing register, newest period first. */
export async function listFilings() {
  return db.gstFiling.findMany({ orderBy: [{ filedAt: "desc" }, { id: "desc" }] });
}

/** Aggregate turnover (taxable value of sales less credit notes) of the financial year before the one containing `d`. */
export async function previousYearTurnover(d: Date): Promise<number> {
  const y = (d.getUTCMonth() >= 3 ? d.getUTCFullYear() : d.getUTCFullYear() - 1) - 1;
  const where = { date: { gte: new Date(Date.UTC(y, 3, 1)), lte: new Date(Date.UTC(y + 1, 2, 31)) } };
  const [sales, notes] = await Promise.all([
    db.outgoing.aggregate({ where, _sum: { taxable: true } }),
    db.returnDoc.aggregate({ where: { ...where, direction: "FROM_CLIENT" }, _sum: { taxable: true } }),
  ]);
  return round2(num(sales._sum.taxable) - num(notes._sum.taxable));
}
