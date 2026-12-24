import "server-only";
import { db } from "@/lib/db";
import { num, getStockLedger } from "@/lib/queries";
import { costWithoutTax } from "@/lib/report-math";
import { loadGst } from "@/lib/gst-reports";
import { STAFF_KINDS } from "@/lib/constants";
import type { DateRange } from "@/lib/dates";
import { dayBook, rateWise, register, stockSummary, type RegisterLine, type Voucher } from "@/lib/reports";

// Database side of the Tally-style reports (src/lib/reports.ts). Every query goes through the business-scoped client,
// so cancelled invoices and job work challans are already left out (src/lib/tenant.ts).

const inRange = (r: DateRange) => ({ gte: r.from, lte: r.to });
const lineTax = (l: { cgst: unknown; sgst: unknown; igst: unknown; cess: unknown }) => num(l.cgst) + num(l.sgst) + num(l.igst) + num(l.cess);

/** Credit notes raised against an invoice that was later cancelled count nowhere (as in the P&L). */
async function liveNoteFilter() {
  const cancelled = (await db.outgoing.findMany({ where: { cancelled: true }, select: { id: true } })).map((o) => o.id);
  return cancelled.length ? { OR: [{ originalOutgoingId: null }, { originalOutgoingId: { notIn: cancelled } }] } : {};
}

// ------------------------------------------------------------------ day book

export async function loadDayBook(r: DateRange) {
  const date = inRange(r);
  const [sales, purchases, notes, payments, expenses, staff, journals] = await Promise.all([
    db.outgoing.findMany({ where: { date }, select: { id: true, date: true, createdAt: true, invoiceNo: true, challanNo: true, amount: true, tcs: true, party: { select: { name: true } } } }),
    db.incoming.findMany({ where: { date }, select: { id: true, date: true, createdAt: true, billNo: true, amount: true, freight: true, tds: true, party: { select: { name: true } } } }),
    db.returnDoc.findMany({ where: { date }, select: { id: true, date: true, createdAt: true, noteNo: true, direction: true, amount: true, reason: true, party: { select: { name: true } } } }),
    db.payment.findMany({
      where: { date },
      select: { id: true, date: true, createdAt: true, direction: true, amount: true, tds: true, chequeNo: true, reference: true, chequeStatus: true, party: { select: { name: true } }, mode: { select: { name: true } } },
    }),
    db.expense.findMany({ where: { date }, select: { id: true, date: true, createdAt: true, amount: true, paidTo: true, note: true, category: { select: { name: true } } } }),
    db.staffPayment.findMany({ where: { date }, select: { id: true, date: true, createdAt: true, amount: true, kind: true, staff: { select: { name: true } } } }),
    db.journal.findMany({ where: { date }, select: { id: true, date: true, createdAt: true, amount: true, note: true, debitAccount: { select: { name: true } }, creditAccount: { select: { name: true } } } }),
  ]);
  const v: Voucher[] = [];
  for (const o of sales)
    v.push({ key: `s${o.id}`, date: o.date, sort: o.createdAt.getTime(), type: "Sale", no: o.invoiceNo ?? o.challanNo ?? "", party: o.party.name, details: "", amount: num(o.amount) + num(o.tcs), href: `/print/outgoing/${o.id}` });
  for (const p of purchases)
    v.push({
      key: `p${p.id}`,
      date: p.date,
      sort: p.createdAt.getTime(),
      type: "Purchase",
      no: p.billNo ?? "",
      party: p.party.name,
      details: num(p.freight) > 0 ? `Freight ${num(p.freight).toFixed(2)}` : "",
      amount: num(p.amount) + num(p.freight),
      href: `/print/incoming/${p.id}`,
    });
  for (const n of notes)
    v.push({
      key: `n${n.id}`,
      date: n.date,
      sort: n.createdAt.getTime(),
      type: n.direction === "FROM_CLIENT" ? "Credit note" : "Debit note",
      no: n.noteNo ?? "",
      party: n.party.name,
      details: n.reason ?? "",
      amount: num(n.amount),
      href: `/print/return/${n.id}`,
    });
  for (const p of payments) {
    const bounced = p.chequeStatus === "BOUNCED";
    v.push({
      key: `m${p.id}`,
      date: p.date,
      sort: p.createdAt.getTime(),
      type: p.direction === "IN" ? "Receipt" : "Payment",
      no: p.chequeNo ?? p.reference ?? "",
      party: p.party.name,
      details: [p.mode?.name, num(p.tds) > 0 ? `TDS ${num(p.tds).toFixed(2)}` : null, bounced ? "Cheque bounced" : null].filter(Boolean).join(" · "),
      // a bounced cheque settled nothing
      amount: bounced ? 0 : num(p.amount),
    });
  }
  for (const e of expenses) v.push({ key: `e${e.id}`, date: e.date, sort: e.createdAt.getTime(), type: "Expense", no: "", party: e.paidTo ?? "", details: [e.category.name, e.note].filter(Boolean).join(" · "), amount: num(e.amount) });
  const kindLabel = new Map<string, string>(STAFF_KINDS.map((k) => [k.value, k.label] as [string, string]));
  for (const s of staff) v.push({ key: `w${s.id}`, date: s.date, sort: s.createdAt.getTime(), type: "Salary", no: "", party: s.staff.name, details: kindLabel.get(s.kind) ?? s.kind, amount: num(s.amount) });
  for (const j of journals)
    v.push({ key: `j${j.id}`, date: j.date, sort: j.createdAt.getTime(), type: "Journal", no: "", party: `${j.debitAccount.name} Dr / ${j.creditAccount.name} Cr`, details: j.note ?? "", amount: num(j.amount) });
  return dayBook(v);
}

// ------------------------------------------------------------------ stock summary

export async function loadStockSummary(r: DateRange) {
  const { items, valuation } = await getStockLedger();
  return stockSummary(
    items.map((i) => ({
      itemId: i.id,
      name: i.name,
      unit: i.unit,
      openingQty: num(i.openingQty),
      openingValue: num(i.openingValue),
      fallback: costWithoutTax({ purchaseRate: num(i.purchaseRate), gstRate: num(i.gstRate), cessRate: num(i.cessRate), rateIncludesTax: i.rateIncludesTax, taxability: i.taxability }),
      isService: i.isService,
    })),
    valuation,
    r,
  );
}

// ------------------------------------------------------------------ registers

const LINE_SELECT = { quantity: true, amount: true, cgst: true, sgst: true, igst: true, cess: true, item: { select: { id: true, name: true, unit: true } } } as const;

/** Sales less credit notes (sales: true) or purchases less debit notes, line by line. */
export async function loadRegisterLines(r: DateRange, sales: boolean): Promise<RegisterLine[]> {
  const date = inRange(r);
  const notes = await liveNoteFilter();
  const head = { partyId: true, reverseCharge: true, party: { select: { name: true } } } as const;
  const [docLines, noteLines] = await Promise.all([
    sales
      ? db.outgoingLine.findMany({ where: { outgoing: { date } }, select: { ...LINE_SELECT, outgoing: { select: head } } })
      : db.incomingLine.findMany({ where: { incoming: { date } }, select: { ...LINE_SELECT, incoming: { select: head } } }),
    db.returnLine.findMany({
      where: { returnDoc: { AND: [{ date, direction: sales ? "FROM_CLIENT" : "TO_SUPPLIER" }, notes] } },
      select: { ...LINE_SELECT, returnDoc: { select: { partyId: true, party: { select: { name: true } } } } },
    }),
  ]);
  const out: RegisterLine[] = [];
  for (const l of docLines) {
    const h = "outgoing" in l ? l.outgoing : l.incoming;
    // under reverse charge the party is billed the taxable value only: the tax is paid to the government directly
    out.push({ partyId: h.partyId, partyName: h.party.name, itemId: l.item.id, itemName: l.item.name, unit: l.item.unit, qty: num(l.quantity), taxable: num(l.amount), tax: h.reverseCharge ? 0 : lineTax(l), sign: 1 });
  }
  for (const l of noteLines)
    out.push({ partyId: l.returnDoc.partyId, partyName: l.returnDoc.party.name, itemId: l.item.id, itemName: l.item.name, unit: l.item.unit, qty: num(l.quantity), taxable: num(l.amount), tax: lineTax(l), sign: -1 });
  return out;
}

export async function loadRegister(r: DateRange, sales: boolean, by: "item" | "party") {
  return register(await loadRegisterLines(r, sales), by);
}

// ------------------------------------------------------------------ GST rate-wise

/** Same documents as the GST returns pages (and their GSTIN choice): sales less credit notes, purchases less debit notes. */
export async function loadRateWise(r: DateRange) {
  const g = await loadGst(r);
  return {
    sales: rateWise([...g.sales.map((doc) => ({ doc, sign: 1 as const })), ...g.creditNotes.map((doc) => ({ doc, sign: -1 as const }))]),
    purchases: rateWise([...g.purchases.map((doc) => ({ doc, sign: 1 as const })), ...g.expenses.map((doc) => ({ doc, sign: 1 as const })), ...g.debitNotes.map((doc) => ({ doc, sign: -1 as const }))]),
  };
}
