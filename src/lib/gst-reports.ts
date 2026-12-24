import "server-only";
import { cache } from "react";
import { db } from "@/lib/db";
import { withCancelled } from "@/lib/tenant";
import { getBusiness, num } from "@/lib/queries";
import { isValidGstin, isValidHsn, normaliseGstin, round2, stateFromGstin, type GstScheme, type PartyGstType, type Taxability } from "@/lib/gst";
import { fyOf, hsnDigitsRequired, isServiceCode, needsEwayBill, uqcOf, type BookInvoice, type GstDoc, type GstLine, type Seller } from "@/lib/gst-math";
import type { DateRange } from "@/lib/dates";
import type { AdvanceTables } from "@/lib/advances";
import { loadAdvances } from "@/lib/advances-server";
import { gstinWhere, sellerOf } from "@/lib/branches";
import { selectedGstin } from "@/lib/branches-server";

// Loads the GST data of the active business for a period and turns it into GstDoc records (src/lib/gst-math.ts).
// Every query goes through the scoped `db`, so only the active business is ever read.

type PartyRow = { id: number; name: string; gstType: string; gstin: string | null; stateCode: string | null; state: string | null; city: string | null; address: string | null; pincode: string | null };
type ItemRow = { name: string; unit: string; hsn: string | null; gstRate: unknown; cessRate: unknown; taxability: string; hsnDescription: string | null; isService: boolean };
type LineRow = { quantity: unknown; amount: unknown; discountPct?: unknown; hsn: string | null; gstRate: unknown; cessRate: unknown; cgst: unknown; sgst: unknown; igst: unknown; cess: unknown; item: ItemRow };
type HeadRow = { id: number; date: Date; amount: unknown; taxable: unknown; cgst: unknown; sgst: unknown; igst: unknown; cess: unknown; placeOfSupply: string | null; party: PartyRow; lines: LineRow[] };

export const PARTY_SELECT = { id: true, name: true, gstType: true, gstin: true, stateCode: true, state: true, city: true, address: true, pincode: true } as const;
export const LINE_INCLUDE = { item: { select: { name: true, unit: true, hsn: true, gstRate: true, cessRate: true, taxability: true, hsnDescription: true, isService: true } } } as const;

const TYPES: PartyGstType[] = ["REGULAR", "COMPOSITION", "UNREGISTERED", "CONSUMER", "SEZ", "OVERSEAS", "UIN"];

/** A party with a valid GSTIN but left as "unregistered" is treated as a regular registered party. */
export function partyType(p: Pick<PartyRow, "gstType" | "gstin">): PartyGstType {
  const t = TYPES.includes(p.gstType as PartyGstType) ? (p.gstType as PartyGstType) : "UNREGISTERED";
  if (t === "UNREGISTERED" && isValidGstin(p.gstin)) return "REGULAR";
  return t;
}

const taxabilityOf = (t: string): Taxability => (t === "EXEMPT" || t === "NIL" || t === "NON_GST" ? t : "TAXABLE");

function toLine(l: LineRow): GstLine {
  const hsn = (l.hsn || l.item.hsn || "").trim();
  return {
    hsn,
    desc: l.item.name,
    unit: l.item.unit,
    uqc: uqcOf(l.item.unit),
    qty: num(l.quantity),
    rate: num(l.gstRate),
    cessRate: num(l.cessRate),
    taxability: taxabilityOf(l.item.taxability),
    isService: l.item.isService || isServiceCode(hsn),
    hsnDesc: l.item.hsnDescription?.trim() || undefined,
    discountPct: num(l.discountPct ?? 0),
    txval: round2(num(l.amount)),
    iamt: num(l.igst),
    camt: num(l.cgst),
    samt: num(l.sgst),
    csamt: num(l.cess),
  };
}

function posOf(h: Pick<HeadRow, "placeOfSupply" | "party">, sellerState: string): string {
  return h.placeOfSupply || h.party.stateCode || (isValidGstin(h.party.gstin) ? stateFromGstin(h.party.gstin) : null) || sellerState;
}

export function toDoc(h: HeadRow, kind: GstDoc["kind"], no: string, sellerState: string, extra: Partial<GstDoc> = {}): GstDoc {
  const lines = h.lines.map(toLine);
  // older entries were saved before GST: their header taxable value is the whole amount
  const txval = num(h.taxable) || round2(lines.reduce((s, l) => s + l.txval, 0));
  return {
    id: h.id,
    kind,
    no,
    date: h.date,
    partyId: h.party.id,
    partyName: h.party.name,
    gstin: normaliseGstin(h.party.gstin),
    partyType: partyType(h.party),
    pos: posOf(h, sellerState),
    reverseCharge: false,
    itcEligible: true,
    total: num(h.amount),
    lines,
    txval,
    iamt: num(h.igst),
    camt: num(h.cgst),
    samt: num(h.sgst),
    csamt: num(h.cess),
    ...extra,
  };
}

export type GstContext = {
  business: Awaited<ReturnType<typeof getBusiness>>;
  scheme: GstScheme;
  sellerState: string;
  gstin: string;
};

export const gstContext = cache(async (): Promise<GstContext> => {
  // returns are per GSTIN: with a branch picked (src/lib/branches.ts), its GSTIN and state stand in for the main one
  const business = sellerOf(await getBusiness(), (await selectedGstin()).branch);
  const scheme = (["REGULAR", "COMPOSITION", "UNREGISTERED"].includes(business.gstScheme) ? business.gstScheme : "UNREGISTERED") as GstScheme;
  return { business, scheme, sellerState: business.gstState, gstin: normaliseGstin(business.gstin) };
});

export type GstData = { cancelledInvoices: string[]; sales: GstDoc[]; creditNotes: GstDoc[]; purchases: GstDoc[]; debitNotes: GstDoc[]; expenses: GstDoc[]; advances: AdvanceTables };

/** Everything a return needs for the period, read once per request. */
export const loadGstData = cache(async (fromIso: string, toIso: string): Promise<GstData> => {
  const range = { from: new Date(fromIso), to: new Date(toIso) };
  const { sellerState } = await gstContext();
  const where = { date: { gte: range.from, lte: range.to }, ...gstinWhere((await selectedGstin()).sel) };
  const advancesP = loadAdvances(range.from, range.to); // tables 11A and 11B, read alongside the rest
  const [out, inc, rets, exps, cancelled] = await Promise.all([
    db.outgoing.findMany({ where, orderBy: [{ date: "asc" }, { id: "asc" }], include: { party: { select: PARTY_SELECT }, lines: { include: LINE_INCLUDE } } }),
    db.incoming.findMany({ where, orderBy: [{ date: "asc" }, { id: "asc" }], include: { party: { select: PARTY_SELECT }, lines: { include: LINE_INCLUDE } } }),
    db.returnDoc.findMany({ where, orderBy: [{ date: "asc" }, { id: "asc" }], include: { party: { select: PARTY_SELECT }, lines: { include: LINE_INCLUDE } } }),
    db.expense.findMany({ where, orderBy: [{ date: "asc" }, { id: "asc" }] }),
    // cancelled invoices count only in the documents issued table (13)
    db.outgoing.findMany({ where: { ...where, cancelled: true, invoiceNo: { not: null } }, select: { invoiceNo: true } }),
  ]);
  const cancelledInvoices = cancelled.map((c) => c.invoiceNo ?? "").filter(Boolean);

  const sales = out.map((o) => toDoc(o, "SALE", o.invoiceNo || o.challanNo || `#${o.id}`, sellerState, saleExtra(o)));
  const purchases = inc.map((i) => toDoc(i, "PURCHASE", i.billNo || `#${i.id}`, sellerState, purchaseExtra(i)));
  // notes carry the number and date of the invoice or bill they are against (it may since have been cancelled)
  const [origOut, origIn] = await Promise.all([
    originals("out", rets.map((r) => r.originalOutgoingId)),
    originals("in", rets.map((r) => r.originalIncomingId)),
  ]);
  const noteExtra = (r: (typeof rets)[number]): Partial<GstDoc> => {
    const o = r.originalOutgoingId ? origOut.get(r.originalOutgoingId) : r.originalIncomingId ? origIn.get(r.originalIncomingId) : undefined;
    return { refNo: o?.no ?? r.reference ?? undefined, refDate: o?.date, reasonCode: r.reasonCode ?? undefined };
  };
  const creditNotes = rets.filter((r) => r.direction === "FROM_CLIENT").map((r) => toDoc(r, "CREDIT_NOTE", r.noteNo || `CN-${r.id}`, sellerState, noteExtra(r)));
  const debitNotes = rets.filter((r) => r.direction !== "FROM_CLIENT").map((r) => toDoc(r, "DEBIT_NOTE", r.noteNo || `DN-${r.id}`, sellerState, noteExtra(r)));

  const expenses: GstDoc[] = exps
    .filter((e) => num(e.cgst) + num(e.sgst) + num(e.igst) > 0)
    .map((e) => {
      const gstin = normaliseGstin(e.supplierGstin);
      const txval = num(e.taxable) || num(e.amount);
      const tax = num(e.cgst) + num(e.sgst) + num(e.igst);
      const line: GstLine = {
        hsn: "",
        desc: e.paidTo || "Expense",
        unit: "",
        uqc: "OTH",
        qty: 1,
        rate: txval ? round2((tax / txval) * 100) : 0,
        cessRate: 0,
        taxability: "TAXABLE",
        isService: true,
        txval,
        iamt: num(e.igst),
        camt: num(e.cgst),
        samt: num(e.sgst),
        csamt: 0,
      };
      return {
        id: e.id,
        kind: "EXPENSE" as const,
        no: `EXP-${e.id}`,
        date: e.date,
        partyId: null,
        partyName: e.paidTo || "Expense",
        gstin,
        partyType: isValidGstin(gstin) ? ("REGULAR" as const) : ("UNREGISTERED" as const),
        pos: num(e.igst) > 0 ? "" : sellerState,
        reverseCharge: false,
        itcEligible: e.itcEligible,
        total: num(e.amount),
        lines: [line],
        txval,
        iamt: line.iamt,
        camt: line.camt,
        samt: line.samt,
        csamt: 0,
      };
    });

  return { cancelledInvoices, sales, creditNotes, purchases, debitNotes, expenses, advances: await advancesP };
});

type SaleHead = { reverseCharge: boolean; truckNo: string | null; lut: boolean; ewayBillNo: string | null };
export const saleExtra = (o: SaleHead): Partial<GstDoc> => ({
  reverseCharge: o.reverseCharge,
  vehicleNo: o.truckNo ?? undefined,
  lut: o.lut,
  ewayBillNo: o.ewayBillNo ?? undefined,
});

type PurchaseHead = { reverseCharge: boolean; itcEligible: boolean; billOfEntryNo: string | null; billOfEntryDate: Date | null; portCode: string | null };
const purchaseExtra = (i: PurchaseHead): Partial<GstDoc> => ({
  reverseCharge: i.reverseCharge,
  itcEligible: i.itcEligible,
  boeNo: i.billOfEntryNo ?? undefined,
  boeDate: i.billOfEntryDate ?? undefined,
  portCode: i.portCode ?? undefined,
});

/** Number and date of the invoices (out) or purchase bills (in) that notes are against. */
async function originals(side: "out" | "in", ids: (number | null)[]): Promise<Map<number, { no: string; date: Date }>> {
  const list = [...new Set(ids.filter((x): x is number => !!x))];
  if (!list.length) return new Map();
  if (side === "out") {
    const rows = await db.outgoing.findMany({ where: withCancelled({ id: { in: list } }), select: { id: true, date: true, invoiceNo: true, challanNo: true } });
    return new Map(rows.map((r) => [r.id, { no: r.invoiceNo || r.challanNo || `#${r.id}`, date: r.date }]));
  }
  const rows = await db.incoming.findMany({ where: { id: { in: list } }, select: { id: true, date: true, billNo: true } });
  return new Map(rows.map((r) => [r.id, { no: r.billNo || `#${r.id}`, date: r.date }]));
}

export function loadGst(range: DateRange) {
  return loadGstData(range.from.toISOString(), range.to.toISOString());
}

/** Purchases from registered suppliers, for matching with GSTR-2B. */
export function booksFor2b(purchases: GstDoc[]): BookInvoice[] {
  return purchases
    .filter((p) => isValidGstin(p.gstin))
    .map((p) => ({ id: p.id, ctin: p.gstin, supplier: p.partyName, inum: p.no, date: p.date, val: p.total, txval: p.txval, iamt: p.iamt, camt: p.camt, samt: p.samt, csamt: p.csamt }));
}

type Named = { id: number; name: string };

export type GstWarnings = {
  partiesWithoutGstin: Named[];
  /** any party with a GSTIN typed in that fails the format or check digit */
  invalidGstins: Named[];
  itemsWithoutHsn: Named[];
  /** HSN digits the law asks for (4 or 6, by the previous year's turnover) and the products whose code is shorter */
  hsnDigits: number;
  itemsShortHsn: Named[];
  salesWithoutInvoiceNo: number;
  /** goods sales over Rs 50,000 in the period with no e-way bill number */
  ewayPending: { id: number; no: string; total: number }[];
};

/** Problems to fix before filing. sales are the period's sales, from loadGst. */
export async function gstWarnings(range: DateRange, scheme: GstScheme, sales: GstDoc[] = []): Promise<GstWarnings> {
  const fyStartYear = Number(fyOf(range.from).slice(0, 4));
  const prevStart = new Date(Date.UTC(fyStartYear - 1, 3, 1));
  const prevEnd = new Date(Date.UTC(fyStartYear, 2, 31));
  const regular = scheme === "REGULAR";
  const [registered, typed, items, salesWithoutInvoiceNo, lastYear] = await Promise.all([
    db.party.findMany({ where: { active: true, gstType: { in: ["REGULAR", "COMPOSITION", "SEZ"] } }, select: { id: true, name: true, gstin: true }, orderBy: { name: "asc" } }),
    db.party.findMany({ where: { active: true, gstin: { not: null }, NOT: { gstin: "" } }, select: { id: true, name: true, gstin: true }, orderBy: { name: "asc" } }),
    regular
      ? db.item.findMany({ where: { active: true, taxability: { not: "NON_GST" } }, select: { id: true, name: true, hsn: true }, orderBy: { name: "asc" } })
      : Promise.resolve([] as { id: number; name: string; hsn: string | null }[]),
    regular ? db.outgoing.count({ where: { date: { gte: range.from, lte: range.to }, OR: [{ invoiceNo: null }, { invoiceNo: "" }] } }) : Promise.resolve(0),
    regular ? db.outgoing.aggregate({ where: { date: { gte: prevStart, lte: prevEnd } }, _sum: { taxable: true } }) : Promise.resolve(null),
  ]);
  const hsnDigits = hsnDigitsRequired(num(lastYear?._sum.taxable));
  const pick = ({ id, name }: Named) => ({ id, name });
  return {
    partiesWithoutGstin: registered.filter((p) => !isValidGstin(p.gstin)).map(pick),
    invalidGstins: typed.filter((p) => !isValidGstin(p.gstin)).map(pick),
    itemsWithoutHsn: items.filter((i) => !isValidHsn(i.hsn)).map(pick),
    hsnDigits,
    itemsShortHsn: items.filter((i) => isValidHsn(i.hsn) && (i.hsn ?? "").trim().length < hsnDigits).map(pick),
    salesWithoutInvoiceNo,
    ewayPending: regular ? sales.filter(needsEwayBill).map((d) => ({ id: d.id, no: d.no, total: d.total })) : [],
  };
}

/** One sale with everything the e-invoice and e-way bill files need. */
export async function saleForDocs(id: number) {
  const { sellerState, business, gstin } = await gstContext();
  const o = await db.outgoing.findFirst({ where: { id }, include: { party: { select: PARTY_SELECT }, lines: { include: LINE_INCLUDE } } });
  if (!o) return null;
  const doc = toDoc(o, "SALE", o.invoiceNo || o.challanNo || `#${o.id}`, sellerState, saleExtra(o));
  const seller: Seller = {
    gstin,
    legalName: business.legalName || business.businessName,
    tradeName: business.businessName,
    address: business.address,
    city: "",
    pincode: business.pincode,
    state: sellerState,
    phone: business.phone,
    email: business.email,
  };
  const buyer = { address: o.party.address ?? "", city: o.party.city ?? "", pincode: o.party.pincode ?? "" };
  return { doc, seller, buyer, distanceKm: o.distanceKm ?? 0 };
}
