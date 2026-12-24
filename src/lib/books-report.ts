import "server-only";
import { cache } from "react";
import { db } from "@/lib/db";
import { notBounced } from "@/lib/filters";
import { getSummary } from "@/lib/queries";
import { BOOKS_START, dayBefore, fixedAssets } from "@/lib/books";
import {
  balanceSheet,
  depreciation,
  fyStartOf,
  groupNature,
  post,
  sectionOfGroup,
  trialBalance,
  type BalanceSheet,
  type TbLine,
  type TrialBalance,
} from "@/lib/books-math";

// Every ledger of the business as at a date, built by posting each record as a double entry, so the trial balance
// agrees by construction and any difference points at a record that does not add up.

const n = (v: unknown) => (v === null || v === undefined ? 0 : Number(v));
const tax = (s: { cgst?: unknown; sgst?: unknown; igst?: unknown; cess?: unknown }) => n(s.cgst) + n(s.sgst) + n(s.igst) + n(s.cess);

type L = Omit<TbLine, "amount">;
const SALES: L = { key: "sales", name: "Sales", section: "Sales accounts", nature: "income" };
const SALES_RET: L = { key: "sales:returns", name: "Sales returns (credit notes)", section: "Sales accounts", nature: "income" };
const PURCHASES: L = { key: "purchases", name: "Purchases", section: "Purchase accounts", nature: "expense" };
const PURCHASE_RET: L = { key: "purchases:returns", name: "Purchase returns (debit notes)", section: "Purchase accounts", nature: "expense" };
const FREIGHT: L = { key: "freight", name: "Freight inward", section: "Direct expenses", nature: "expense" };
const ROUND: L = { key: "roundoff", name: "Round off", section: "Indirect expenses", nature: "expense" };
const STAFF: L = { key: "staff", name: "Salaries and wages", section: "Indirect expenses", nature: "expense" };
const STAFF_ADV: L = { key: "staff:advances", name: "Advances to staff", section: "Loans and advances (asset)", nature: "asset" };
const DEP: L = { key: "depreciation", name: "Depreciation", section: "Indirect expenses", nature: "expense" };
const OUT_GST: L = { key: "gst:output", name: "Output GST", section: "Duties and taxes", nature: "tax" };
const IN_GST: L = { key: "gst:input", name: "Input GST (tax credit)", section: "Duties and taxes", nature: "tax" };
const RCM_GST: L = { key: "gst:rcm", name: "GST payable on reverse charge", section: "Duties and taxes", nature: "tax" };
const ADV_GST: L = { key: "gst:advance", name: "Output GST on advances received", section: "Duties and taxes", nature: "tax" };
const ADV_GST_ADJ: L = { key: "gst:advance-adj", name: "GST on advances, to adjust against invoices", section: "Duties and taxes", nature: "tax" };
const ITC_REV: L = { key: "gst:itc-reversed", name: "Input tax credit reversed (to reclaim)", section: "Current assets", nature: "asset" };
const TDS_REC: L = { key: "tds:receivable", name: "TDS deducted by clients (receivable)", section: "Current assets", nature: "asset" };
const TDS_PAY: L = { key: "tds:payable", name: "TDS deducted by us (payable)", section: "Duties and taxes", nature: "liability" };
const TCS_PAY: L = { key: "tcs:payable", name: "TCS collected (payable)", section: "Duties and taxes", nature: "liability" };
const BOOKS_STOCK: L = { key: "stock:books", name: "Stock at the start of the books", section: "Stock", nature: "stock" };
const OPENING_DIFF: L = { key: "opening:diff", name: "Difference in opening balances", section: "Difference in opening balances", nature: "capital" };
const DEBTORS: L = { key: "debtors", name: "Sundry debtors (clients)", section: "Sundry debtors", nature: "asset" };
const CLIENT_ADV: L = { key: "debtors:advances", name: "Advances received from clients", section: "Current liabilities", nature: "liability" };
const CREDITORS: L = { key: "creditors", name: "Sundry creditors (suppliers)", section: "Sundry creditors", nature: "liability" };
const SUPPLIER_ADV: L = { key: "creditors:advances", name: "Advances paid to suppliers", section: "Loans and advances (asset)", nature: "asset" };
const cash = (mode: string | null): L => ({
  key: `cash:${mode ?? ""}`,
  name: mode ? `Cash and bank: ${mode}` : "Cash and bank (payment mode not set)",
  section: "Cash and bank",
  nature: "asset",
});

export type PartyLine = { id: number; name: string; type: string; amount: number };
export type Snapshot = { lines: TbLine[]; parties: PartyLine[] };

/** Every ledger from the start of the books up to and including `asOf`. */
const snapshotOn = cache(async (iso: string): Promise<Snapshot> => {
  const asOf = new Date(iso);
  const upTo = { date: { lte: asOf } };
  const [
    parties,
    items,
    modes,
    categories,
    cancelled,
    sales,
    salesByParty,
    purchases,
    purchasesByParty,
    returns,
    pays,
    advances,
    expenses,
    staff,
    accounts,
    debits,
    credits,
    assets,
  ] = await Promise.all([
    db.party.findMany({ select: { id: true, name: true, type: true, openingBalance: true } }),
    db.item.aggregate({ _sum: { openingValue: true } }),
    db.option.findMany({ where: { kind: "PAYMENT_MODE" }, select: { id: true, name: true } }),
    db.option.findMany({ where: { kind: "EXPENSE_CATEGORY" }, select: { id: true, name: true } }),
    db.outgoing.findMany({ where: { cancelled: true }, select: { id: true } }),
    db.outgoing.groupBy({
      by: ["reverseCharge"],
      where: upTo,
      _sum: { amount: true, taxable: true, cgst: true, sgst: true, igst: true, cess: true, tcs: true },
    }),
    db.outgoing.groupBy({ by: ["partyId"], where: upTo, _sum: { amount: true, tcs: true } }),
    db.incoming.groupBy({
      by: ["itcEligible", "reverseCharge"],
      where: upTo,
      _sum: { amount: true, taxable: true, cgst: true, sgst: true, igst: true, cess: true, freight: true, tds: true, itcReversed: true },
    }),
    db.incoming.groupBy({ by: ["partyId"], where: upTo, _sum: { amount: true, freight: true, tds: true } }),
    db.returnDoc.findMany({
      where: upTo,
      select: { partyId: true, direction: true, amount: true, taxable: true, cgst: true, sgst: true, igst: true, cess: true, originalOutgoingId: true },
    }),
    db.payment.groupBy({ by: ["partyId", "direction", "modeId"], where: { ...upTo, ...notBounced }, _sum: { amount: true, tds: true } }),
    db.payment.aggregate({
      where: { ...upTo, ...notBounced, advance: true, adjustedOutgoingId: null },
      _sum: { advanceCgst: true, advanceSgst: true, advanceIgst: true, advanceCess: true },
    }),
    db.expense.groupBy({ by: ["itcEligible", "modeId", "categoryId"], where: upTo, _sum: { amount: true, taxable: true } }),
    db.staffPayment.groupBy({ by: ["kind", "modeId"], where: upTo, _sum: { amount: true } }),
    db.ledgerAccount.findMany(),
    db.journal.groupBy({ by: ["debitAccountId"], where: upTo, _sum: { amount: true } }),
    db.journal.groupBy({ by: ["creditAccountId"], where: upTo, _sum: { amount: true } }),
    fixedAssets(asOf),
  ]);

  const map = new Map<string, TbLine>();
  const modeName = new Map(modes.map((m) => [m.id, m.name]));
  const catName = new Map(categories.map((c) => [c.id, c.name]));
  const party = new Map<number, number>();
  const toParty = (id: number, amount: number) => party.set(id, (party.get(id) ?? 0) + amount);

  // opening balances: clients owe us (debit), we owe suppliers (credit), stock and ledger accounts as entered
  let opening = 0;
  for (const p of parties) {
    const o = p.type === "CLIENT" ? n(p.openingBalance) : -n(p.openingBalance);
    toParty(p.id, o);
    opening += o;
  }
  const booksStock = n(items._sum.openingValue);
  post(map, BOOKS_STOCK, booksStock);
  opening += booksStock;
  for (const a of accounts) opening += n(a.openingBalance);
  post(map, OPENING_DIFF, -opening);

  // sales: the client owes the bill plus TCS (the bill amount excludes TCS); sales at taxable value, GST owed to the government, TCS collected, the rest is
  // round-off. Under reverse charge the client pays the GST to the government, so none is ours.
  for (const s of sales) {
    const t = s.reverseCharge ? 0 : tax(s._sum);
    const tcs = n(s._sum.tcs);
    post(map, SALES, -n(s._sum.taxable));
    post(map, OUT_GST, -t);
    post(map, TCS_PAY, -tcs);
    post(map, ROUND, -(n(s._sum.amount) - n(s._sum.taxable) - t));
  }
  for (const s of salesByParty) toParty(s.partyId, n(s._sum.amount) + n(s._sum.tcs));

  // purchases: the supplier is owed the bill and the freight, less TDS we deduct. GST with input tax credit is a tax
  // asset, without it part of what the goods cost. Under reverse charge we pay the GST to the government ourselves.
  for (const p of purchases) {
    const t = tax(p._sum);
    const taxable = n(p._sum.taxable);
    const amount = n(p._sum.amount);
    post(map, PURCHASES, taxable + (p.itcEligible ? 0 : t));
    if (p.itcEligible) post(map, IN_GST, t);
    if (p.reverseCharge) {
      post(map, RCM_GST, -t);
      post(map, ROUND, amount - taxable);
    } else {
      post(map, ROUND, amount - taxable - t);
    }
    post(map, FREIGHT, n(p._sum.freight));
    post(map, TDS_PAY, -n(p._sum.tds));
    const rev = n(p._sum.itcReversed);
    post(map, IN_GST, -rev);
    post(map, ITC_REV, rev);
  }
  for (const p of purchasesByParty) toParty(p.partyId, -(n(p._sum.amount) + n(p._sum.freight)) + n(p._sum.tds));

  // credit notes reverse a sale, debit notes reverse a purchase. A credit note against a cancelled invoice counts
  // nowhere, the same as the invoice.
  const cancelledIds = new Set(cancelled.map((c) => c.id));
  for (const r of returns) {
    if (r.originalOutgoingId && cancelledIds.has(r.originalOutgoingId)) continue;
    const t = tax(r);
    const amount = n(r.amount);
    const taxable = n(r.taxable);
    if (r.direction === "FROM_CLIENT") {
      post(map, SALES_RET, taxable);
      post(map, OUT_GST, t);
      post(map, ROUND, amount - taxable - t);
      toParty(r.partyId, -amount);
    } else {
      post(map, PURCHASE_RET, -taxable);
      post(map, IN_GST, -t);
      post(map, ROUND, -(amount - taxable - t));
      toParty(r.partyId, amount);
    }
  }

  // payments: cash moves; the party is settled for the money plus any TDS deducted
  for (const p of pays) {
    const amount = n(p._sum.amount);
    const tds = n(p._sum.tds);
    const mode = p.modeId ? (modeName.get(p.modeId) ?? null) : null;
    if (p.direction === "IN") {
      post(map, cash(mode), amount);
      post(map, TDS_REC, tds);
      toParty(p.partyId, -(amount + tds));
    } else {
      post(map, cash(mode), -amount);
      post(map, TDS_PAY, -tds);
      toParty(p.partyId, amount + tds);
    }
  }
  // GST paid on advances not yet set against an invoice
  const advTax = n(advances._sum.advanceCgst) + n(advances._sum.advanceSgst) + n(advances._sum.advanceIgst) + n(advances._sum.advanceCess);
  post(map, ADV_GST, -advTax);
  post(map, ADV_GST_ADJ, advTax);

  // expenses: with input tax credit only the taxable value is a cost
  for (const e of expenses) {
    const amount = n(e._sum.amount);
    const cost = e.itcEligible ? n(e._sum.taxable) : amount;
    const name = catName.get(e.categoryId) ?? "Expenses";
    post(map, { key: `expense:${e.categoryId}`, name, section: "Indirect expenses", nature: "expense" }, cost);
    post(map, IN_GST, amount - cost);
    post(map, cash(e.modeId ? (modeName.get(e.modeId) ?? null) : null), -amount);
  }
  // staff: advances are money the staff member owes back, everything else is a cost
  for (const s of staff) {
    const amount = n(s._sum.amount);
    post(map, s.kind === "ADVANCE" ? STAFF_ADV : STAFF, amount);
    post(map, cash(s.modeId ? (modeName.get(s.modeId) ?? null) : null), -amount);
  }

  // ledger accounts: opening balance plus journal vouchers
  const dr = new Map(debits.map((d) => [d.debitAccountId, n(d._sum.amount)]));
  const cr = new Map(credits.map((c) => [c.creditAccountId, n(c._sum.amount)]));
  const accumulated = new Map(assets.map((a) => [a.id, depreciation(a, a.openingDate, asOf)]));
  let totalDep = 0;
  for (const a of accounts) {
    const nature = groupNature(a.group);
    let amount = n(a.openingBalance) + (dr.get(a.id) ?? 0) - (cr.get(a.id) ?? 0);
    const dep = accumulated.get(a.id) ?? 0;
    amount -= dep;
    totalDep += dep;
    post(map, { key: `acct:${a.id}`, name: a.name, section: sectionOfGroup(a.group), nature }, amount);
  }
  post(map, DEP, totalDep);

  // parties: clients who owe us are debtors, clients who paid in advance are a liability; the reverse for suppliers
  const byId = new Map(parties.map((p) => [p.id, p]));
  const partyLines: PartyLine[] = [];
  for (const [id, amount] of party) {
    const p = byId.get(id);
    if (!p || Math.abs(amount) < 0.005) continue;
    partyLines.push({ id, name: p.name, type: p.type, amount });
    if (p.type === "CLIENT") post(map, amount >= 0 ? DEBTORS : CLIENT_ADV, amount);
    else post(map, amount <= 0 ? CREDITORS : SUPPLIER_ADV, amount);
  }
  partyLines.sort((a, b) => a.name.localeCompare(b.name));

  const lines = [...map.values()].map((l) => ({ ...l, amount: Math.round(l.amount * 100) / 100 })).filter((l) => l.amount !== 0);
  return { lines, parties: partyLines };
});

export function ledgerSnapshot(asOf: Date): Promise<Snapshot> {
  return snapshotOn(asOf.toISOString());
}

/** Stock value at the end of a day, on the same valuation the profit and loss account uses. */
async function stockOn(d: Date): Promise<number> {
  if (d.getTime() < BOOKS_START.getTime()) return 0;
  return (await getSummary({ from: BOOKS_START, to: d })).closingStock;
}

export type BooksReport = {
  asOf: Date;
  yearStart: Date;
  tb: TrialBalance;
  bs: BalanceSheet;
  parties: PartyLine[];
  /** net profit for the year as the Profit & Loss page shows it, to check the balance sheet against */
  pnlProfit: number;
};

/** Trial balance and balance sheet as at a date, for the financial year that contains it. */
export async function booksReport(asOf: Date): Promise<BooksReport> {
  const yearStart = fyStartOf(asOf);
  const prevEnd = dayBefore(yearStart);
  const [now, before, booksOpeningStock, yearOpening, closing, year] = await Promise.all([
    ledgerSnapshot(asOf),
    ledgerSnapshot(prevEnd),
    db.item.aggregate({ _sum: { openingValue: true } }),
    stockOn(prevEnd),
    stockOn(asOf),
    getSummary({ from: yearStart, to: asOf }),
  ]);
  const booksOpening = n(booksOpeningStock._sum.openingValue);
  const tb = trialBalance(now.lines, before.lines, { booksOpening, yearOpening });
  const bs = balanceSheet(tb, closing);
  // the summary already includes the books (other income, other expenses, depreciation)
  return { asOf, yearStart, tb, bs, parties: now.parties, pnlProfit: year.netProfit };
}
