// GSTR-1 amendment tables: B2BA and B2CLA (table 9A) for invoices, CDNRA (table 9C) for credit notes to registered
// buyers. An amendment is reported in the GSTR-1 of the month it was made, with the first number and date. Pure.

import { normaliseGstin } from "@/lib/gst";
import { B2CL_LIMIT, gstr1Json, isRegistered, portalDate, rateRows, withoutPayment, type GstDoc, type Gstr1 } from "@/lib/gst-math";

export type AmendedDoc = GstDoc & { origNo: string; origDate: Date };

export type Amendments = {
  /** amended invoices to registered buyers and SEZ (9A, B2BA) */
  b2ba: AmendedDoc[];
  /** amended inter-state B2C invoices over the large invoice limit (9A, B2CLA) */
  b2cla: AmendedDoc[];
  /** amended credit notes to registered buyers (9C, CDNRA) */
  cdnra: AmendedDoc[];
  /** amended documents reported only through the B2C summary or exports (not split here; shown for review) */
  other: AmendedDoc[];
};

const inter = (d: GstDoc, sellerState: string) => d.pos !== "" && sellerState !== "" && d.pos !== sellerState;
const b2bLike = (d: GstDoc) => isRegistered(d) || d.partyType === "SEZ" || d.partyType === "UIN";

export function buildAmendments(sales: AmendedDoc[], creditNotes: AmendedDoc[], sellerState: string): Amendments {
  const out: Amendments = { b2ba: [], b2cla: [], cdnra: [], other: [] };
  for (const d of sales) {
    if (d.partyType !== "OVERSEAS" && b2bLike(d)) out.b2ba.push(d);
    else if (d.partyType !== "OVERSEAS" && inter(d, sellerState) && d.total > B2CL_LIMIT) out.b2cla.push(d);
    else out.other.push(d);
  }
  for (const n of creditNotes) {
    if (n.partyType !== "OVERSEAS" && b2bLike(n)) out.cdnra.push(n);
    else out.other.push(n);
  }
  return out;
}

const itemNum = (rt: number) => Math.round(rt * 100) + 1;
const invTyp = (d: GstDoc) => (d.partyType === "SEZ" ? (withoutPayment(d) ? "SEWOP" : "SEWP") : "R");
const itms = (d: GstDoc, withCs = true) =>
  rateRows(d).map((r) => ({
    num: itemNum(r.rt),
    itm_det: withCs ? { rt: r.rt, txval: r.txval, iamt: r.iamt, camt: r.camt, samt: r.samt, csamt: r.csamt } : { rt: r.rt, txval: r.txval, iamt: r.iamt, csamt: r.csamt },
  }));

function byKey<T>(docs: AmendedDoc[], key: (d: AmendedDoc) => string, fn: (d: AmendedDoc) => T): [string, T[]][] {
  const m = new Map<string, T[]>();
  for (const d of docs) m.set(key(d), [...(m.get(key(d)) ?? []), fn(d)]);
  return [...m.entries()];
}

/** The amendment sections of the GSTR-1 JSON, to merge into the main file. Empty sections are left out. */
export function amendmentsJson(a: Amendments) {
  const out: Record<string, unknown> = {};
  if (a.b2ba.length)
    out.b2ba = byKey(
      a.b2ba,
      (d) => normaliseGstin(d.gstin),
      (d) => ({ oinum: d.origNo, oidt: portalDate(d.origDate), inum: d.no, idt: portalDate(d.date), val: d.total, pos: d.pos, rchrg: d.reverseCharge ? "Y" : "N", inv_typ: invTyp(d), itms: itms(d) }),
    ).map(([ctin, inv]) => ({ ctin, inv }));
  if (a.b2cla.length)
    out.b2cla = byKey(
      a.b2cla,
      (d) => d.pos,
      (d) => ({ oinum: d.origNo, oidt: portalDate(d.origDate), inum: d.no, idt: portalDate(d.date), val: d.total, itms: itms(d, false) }),
    ).map(([pos, inv]) => ({ pos, inv }));
  if (a.cdnra.length)
    out.cdnra = byKey(
      a.cdnra,
      (d) => normaliseGstin(d.gstin),
      (d) => ({ ont_num: d.origNo, ont_dt: portalDate(d.origDate), ntty: "C", nt_num: d.no, nt_dt: portalDate(d.date), val: d.total, pos: d.pos, rchrg: "N", inv_typ: invTyp(d), itms: itms(d) }),
    ).map(([ctin, nt]) => ({ ctin, nt }));
  return out;
}

type SheetCol = { header: string; type?: "text" | "money" | "qty" | "date" | "int"; total?: boolean; width?: number };
type SheetCell = string | number | Date | null | undefined;

/** Excel sheets for the amendment tables, in the layout of the other GSTR-1 sheets. */
export function amendmentSheets(a: Amendments): { name: string; title: string; cols: SheetCol[]; rows: SheetCell[][] }[] {
  const cols = (withGstin: boolean): SheetCol[] => [
    ...(withGstin ? [{ header: "GSTIN of recipient", width: 18 }] : []),
    { header: "Party", width: 26 },
    { header: "Original no.", width: 16 },
    { header: "Original date", type: "date" },
    { header: "Revised no.", width: 16 },
    { header: "Revised date", type: "date" },
    { header: "Value", type: "money" },
    { header: "Place of supply", width: 8 },
    { header: "Rate %", type: "qty" },
    { header: "Taxable value", type: "money", total: true },
    { header: "IGST", type: "money", total: true },
    { header: "CGST", type: "money", total: true },
    { header: "SGST", type: "money", total: true },
    { header: "Cess", type: "money", total: true },
  ];
  const rows = (docs: AmendedDoc[], withGstin: boolean): SheetCell[][] =>
    docs.flatMap((d) => rateRows(d).map((r) => [...(withGstin ? [d.gstin] : []), d.partyName, d.origNo, d.origDate, d.no, d.date, d.total, d.pos, r.rt, r.txval, r.iamt, r.camt, r.samt, r.csamt]));
  return [
    { name: "b2ba", title: "amended B2B invoices (9A)", cols: cols(true), rows: rows(a.b2ba, true) },
    { name: "b2cla", title: "amended B2C large invoices (9A)", cols: cols(false), rows: rows(a.b2cla, false) },
    { name: "cdnra", title: "amended credit notes, registered (9C)", cols: cols(true), rows: rows(a.cdnra, true) },
  ];
}

// ------------------------------------------------------------------ IFF

/** IFF lets quarterly filers report B2B invoices of the first two months, up to Rs 50 lakh a month. */
export const IFF_LIMIT = 50_00_000;

/** True for the first and second month of a quarter (April, May, July, August, October, November, January, February). */
export const isIffMonth = (month: number) => month % 3 !== 0;

/** The IFF file: the B2B and registered credit note sections of GSTR-1 (and their amendments). */
export function iffJson(g: Gstr1, gstin: string, fp: string, a?: Amendments) {
  const full = gstr1Json(g, gstin, fp);
  const am = a ? amendmentsJson({ ...a, b2cla: [], other: [] }) : {};
  return { gstin, fp, version: full.version, hash: full.hash, b2b: full.b2b, cdnr: full.cdnr, ...am };
}
