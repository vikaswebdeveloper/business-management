// GSTR-9 (annual return) and GSTR-9C (reconciliation statement) built from a financial year's documents. The tax
// paid (table 9) is the sum of the twelve monthly GSTR-3B set-offs. Pure functions; data comes from gst-reports.

import { isValidGstin, round2 } from "@/lib/gst";
import { addTax, buildGstr1, buildGstr3b, isRegistered, taxTotal, withoutPayment, ZERO, type GstDoc, type GstLine, type Heads, type HsnRow, type Tax } from "@/lib/gst-math";
import type { ItcAdjustments } from "@/lib/gst-itc";

export type YearData = { sales: GstDoc[]; creditNotes: GstDoc[]; purchases: GstDoc[]; debitNotes: GstDoc[]; expenses: GstDoc[] };

export type Gstr9 = {
  /** table 4: outward supplies on which tax is payable */
  t4: { a: Tax; b: Tax; c: Tax; d: Tax; e: Tax; f: Tax; g: Tax; h: Tax; i: Tax; j: Tax; n: Tax };
  /** table 5: outward supplies on which no tax is payable (taxable value only) */
  t5: { a: number; b: number; c: number; d: number; e: number; f: number; g: number; h: number; n: number; o: number };
  /** table 6: input tax credit availed */
  t6: { a: Tax; b: Tax; c: Tax; d: Tax; e: Tax; f: Tax; h: Tax; i: Tax; j: Tax; o: Tax };
  /** table 7: input tax credit reversed */
  t7: { a: Tax; c: Tax; e: Tax; i: Tax; j: Tax };
  /** table 8 (B): credit on inward supplies from registered suppliers, to compare with GSTR-2B on the portal */
  t8b: Tax;
  /** table 9: tax payable and how it was paid, per head */
  t9: { payable: Heads; cash: Heads; itc: Heads; interest: number; lateFee: number };
  /** tables 17 and 18: HSN summaries of outward and inward supplies */
  hsnOut: HsnRow[];
  hsnIn: HsnRow[];
};

const isZeroRated = (d: GstDoc) => d.partyType === "OVERSEAS" || d.partyType === "SEZ" || !!d.lut;
const b2bLike = (d: GstDoc) => isRegistered(d) || d.partyType === "SEZ" || d.partyType === "UIN";
const lineTax = (l: GstLine): Tax => ({ txval: l.txval, iamt: l.iamt, camt: l.camt, samt: l.samt, csamt: l.csamt });
const taxed = (l: GstLine) => l.taxability === "TAXABLE";
const H0: Heads = { i: 0, c: 0, s: 0, cs: 0 };
const addHeads = (a: Heads, b: Heads): Heads => ({ i: round2(a.i + b.i), c: round2(a.c + b.c), s: round2(a.s + b.s), cs: round2(a.cs + b.cs) });
const r2 = (n: number) => round2(n);

/** The twelve months of a financial year starting in April of `fyStart`, as UTC dates. */
export function fyMonths(fyStart: number): { from: Date; to: Date }[] {
  return Array.from({ length: 12 }, (_, i) => ({ from: new Date(Date.UTC(fyStart, 3 + i, 1)), to: new Date(Date.UTC(fyStart, 4 + i, 0)) }));
}

function hsnMap(docs: { d: GstDoc; sign: number }[]): HsnRow[] {
  const m = new Map<string, HsnRow>();
  for (const { d, sign } of docs) {
    for (const l of d.lines) {
      const uqc = l.isService ? "NA" : l.uqc;
      const key = `${l.hsn}|${uqc}|${l.rate}`;
      const prev = m.get(key) ?? { hsn: l.hsn, desc: l.hsnDesc || l.desc, uqc, qty: 0, rt: l.rate, ...ZERO };
      m.set(key, { ...addTax(prev, lineTax(l), sign), hsn: prev.hsn, desc: prev.desc, uqc, rt: prev.rt, qty: r2(prev.qty + sign * (l.isService ? 0 : l.qty)) });
    }
  }
  return [...m.values()].filter((h) => h.txval !== 0 || taxTotal(h) !== 0).sort((a, b) => a.hsn.localeCompare(b.hsn) || a.rt - b.rt);
}

function mergeHsn(rows: HsnRow[]): HsnRow[] {
  const m = new Map<string, HsnRow>();
  for (const h of rows) {
    const key = `${h.hsn}|${h.uqc}|${h.rt}`;
    const prev = m.get(key);
    m.set(key, prev ? { ...addTax(prev, h), hsn: h.hsn, desc: prev.desc, uqc: h.uqc, rt: h.rt, qty: r2(prev.qty + h.qty) } : h);
  }
  return [...m.values()].sort((a, b) => a.hsn.localeCompare(b.hsn) || a.rt - b.rt);
}

export function buildGstr9(data: YearData, sellerState: string, fyStart: number, opts: { adjustments?: ItcAdjustments; interest?: number; lateFee?: number } = {}): Gstr9 {
  let a = ZERO, b = ZERO, c = ZERO, d = ZERO, i4 = ZERO;
  let a5 = 0, b5 = 0, c5 = 0, d5 = 0, e5 = 0, f5 = 0, h5 = 0;

  for (const s of data.sales) {
    const zr = isZeroRated(s);
    const wop = zr && withoutPayment(s);
    for (const l of s.lines) {
      if (l.taxability === "EXEMPT") d5 += l.txval;
      else if (l.taxability === "NIL") e5 += l.txval;
      else if (l.taxability === "NON_GST") f5 += l.txval;
      else if (zr) {
        if (wop) {
          if (s.partyType === "OVERSEAS") a5 += l.txval;
          else b5 += l.txval;
        } else if (s.partyType === "OVERSEAS") c = addTax(c, lineTax(l));
        else d = addTax(d, lineTax(l));
      } else if (s.reverseCharge) c5 += l.txval;
      else if (b2bLike(s)) b = addTax(b, lineTax(l));
      else a = addTax(a, lineTax(l));
    }
  }
  for (const n of data.creditNotes) {
    const wop = isZeroRated(n) && withoutPayment(n);
    for (const l of n.lines) {
      if (taxed(l) && !wop && !n.reverseCharge) i4 = addTax(i4, lineTax(l));
      else h5 += l.txval;
    }
  }

  // monthly GSTR-3B figures: reverse charge liability, credit, and how tax was paid
  let g4 = ZERO, itcOther = ZERO, itcImport = ZERO, itcImportServices = ZERO, itcBlocked = ZERO;
  let cash = H0, itcUsed = H0;
  for (const m of fyMonths(fyStart)) {
    const inMonth = (x: GstDoc) => x.date >= m.from && x.date <= m.to;
    const r = buildGstr3b(
      { sales: data.sales.filter(inMonth), creditNotes: data.creditNotes.filter(inMonth), purchases: data.purchases.filter(inMonth), debitNotes: data.debitNotes.filter(inMonth), expenses: data.expenses.filter(inMonth) },
      sellerState,
    );
    g4 = addTax(g4, r.d);
    itcOther = addTax(itcOther, r.itcOther);
    itcImport = addTax(itcImport, r.itcImport);
    itcImportServices = addTax(itcImportServices, r.itcImportServices);
    itcBlocked = addTax(itcBlocked, r.itcReversed);
    const rc: Heads = { i: r.d.iamt, c: r.d.camt, s: r.d.samt, cs: r.d.csamt };
    cash = addHeads(addHeads(cash, r.setOff.cash), rc);
    for (const u of r.setOff.used) itcUsed = addHeads(itcUsed, { ...H0, [u.to]: u.amount });
  }

  // reverse charge credit split by whether the supplier is registered (6C unregistered, 6D registered)
  let c6 = ZERO, d6 = ZERO;
  for (const p of data.purchases) {
    if (!p.reverseCharge || p.partyType === "OVERSEAS") continue;
    const t: Tax = { txval: 0, iamt: p.iamt, camt: p.camt, samt: p.samt, csamt: p.csamt };
    if (isValidGstin(p.gstin)) d6 = addTax(d6, t);
    else c6 = addTax(c6, t);
  }
  for (const n of data.debitNotes) {
    if (!n.reverseCharge || n.partyType === "OVERSEAS") continue;
    const t: Tax = { txval: 0, iamt: n.iamt, camt: n.camt, samt: n.samt, csamt: n.csamt };
    if (isValidGstin(n.gstin)) d6 = addTax(d6, t, -1);
    else c6 = addTax(c6, t, -1);
  }

  const adj = opts.adjustments ?? { rule42: ZERO, rule37: ZERO, reclaimed: ZERO };
  const b6 = itcOther;
  const h6 = { ...adj.reclaimed, txval: 0 };
  const i6 = addTax(addTax(addTax(addTax(addTax(b6, c6), d6), itcImport), itcImportServices), h6);
  const a6 = i6; // credit availed through GSTR-3B is built from the same documents
  const t7a = { ...adj.rule37, txval: 0 };
  const t7c = { ...adj.rule42, txval: 0 };
  const t7e = { ...itcBlocked, txval: 0 };
  const i7 = addTax(addTax(t7a, t7c), t7e);

  const h4 = addTax(addTax(addTax(addTax(a, b), c), d), g4);
  const n4 = addTax(h4, i4, -1);
  const g5 = r2(a5 + b5 + c5 + d5 + e5 + f5);
  const n5 = r2(g5 - h5);

  const hsn = buildGstr1(data.sales, data.creditNotes, sellerState);

  return {
    t4: { a, b, c, d, e: { ...ZERO }, f: { ...ZERO }, g: g4, h: h4, i: i4, j: { ...ZERO }, n: n4 },
    t5: { a: r2(a5), b: r2(b5), c: r2(c5), d: r2(d5), e: r2(e5), f: r2(f5), g: g5, h: r2(h5), n: n5, o: r2(n4.txval + n5 - g4.txval) },
    t6: { a: a6, b: b6, c: c6, d: d6, e: itcImport, f: itcImportServices, h: h6, i: i6, j: addTax(i6, a6, -1), o: i6 },
    t7: { a: t7a, c: t7c, e: t7e, i: i7, j: addTax(i6, i7, -1) },
    t8b: addTax(b6, h6),
    // tax payable for the year is table 4N (net of credit notes, with reverse charge); cash and credit used are the
    // sums of the monthly set-offs (a month whose notes exceed its sales pays nothing, it does not go negative)
    t9: { payable: { i: n4.iamt, c: n4.camt, s: n4.samt, cs: n4.csamt }, cash, itc: itcUsed, interest: r2(opts.interest ?? 0), lateFee: r2(opts.lateFee ?? 0) },
    hsnOut: mergeHsn([...hsn.hsnB2b, ...hsn.hsnB2c]),
    hsnIn: hsnMap([...data.purchases.map((x) => ({ d: x, sign: 1 })), ...data.debitNotes.map((x) => ({ d: x, sign: -1 }))]),
  };
}

export type Gstr9cRow = { label: string; books: number; returns: number; diff: number };

/**
 * GSTR-9C: the year's figures in the books next to what GSTR-9 reports, with the difference to explain. Books here
 * means the entries themselves (sales, notes, purchases and expenses), before any audit adjustments.
 */
export function buildGstr9c(data: YearData, g9: Gstr9): Gstr9cRow[] {
  const sum = (docs: GstDoc[], f: (d: GstDoc) => number) => r2(docs.reduce((s, d) => s + f(d), 0));
  const turnoverBooks = r2(sum(data.sales, (d) => d.txval) - sum(data.creditNotes, (d) => d.txval));
  const taxableBooks = r2(
    sum(data.sales, (d) => (d.reverseCharge || (isZeroRated(d) && withoutPayment(d)) ? 0 : d.lines.filter(taxed).reduce((s, l) => s + l.txval, 0))) -
      sum(data.creditNotes, (d) => (d.reverseCharge || (isZeroRated(d) && withoutPayment(d)) ? 0 : d.lines.filter(taxed).reduce((s, l) => s + l.txval, 0))),
  );
  const outputBooks = r2(sum(data.sales, taxTotal) - sum(data.creditNotes, taxTotal) + taxTotal(g9.t4.g));
  const itcBooks = r2(
    sum([...data.purchases, ...data.expenses].filter((d) => d.itcEligible), taxTotal) - sum(data.debitNotes.filter((d) => d.itcEligible), taxTotal),
  );
  const returnsTaxable = r2(g9.t4.n.txval - g9.t4.g.txval);
  const returnsPayable = r2(g9.t9.payable.i + g9.t9.payable.c + g9.t9.payable.s + g9.t9.payable.cs);
  const returnsItc = taxTotal(g9.t7.j);
  const row = (label: string, books: number, returns: number): Gstr9cRow => ({ label, books, returns, diff: r2(books - returns) });
  return [
    row("Turnover (net of credit notes)", turnoverBooks, g9.t5.o),
    row("Taxable turnover", taxableBooks, returnsTaxable),
    row("Tax payable (including reverse charge)", outputBooks, returnsPayable),
    row("Input tax credit (net of reversals)", r2(itcBooks - taxTotal(g9.t7.a) - taxTotal(g9.t7.c) + taxTotal(g9.t6.h)), returnsItc),
  ];
}

export type Gstr9Line = { key: string; label: string; t: Tax; bold?: boolean };

/** The lines of GSTR-9 tables 4 to 8 in portal order, for the page and the Excel file. Values only: Tax with txval. */
export function gstr9Lines(g: Gstr9): { title: string; lines: Gstr9Line[] }[] {
  const v = (n: number): Tax => ({ ...ZERO, txval: n });
  return [
    {
      title: "4 Outward supplies, advances and inward supplies on which tax is payable",
      lines: [
        { key: "4A", label: "Supplies made to unregistered persons (B2C)", t: g.t4.a },
        { key: "4B", label: "Supplies made to registered persons (B2B)", t: g.t4.b },
        { key: "4C", label: "Zero rated supply (export) on payment of tax", t: g.t4.c },
        { key: "4D", label: "Supply to SEZs on payment of tax", t: g.t4.d },
        { key: "4E", label: "Deemed exports", t: g.t4.e },
        { key: "4F", label: "Advances on which tax was paid but invoice not issued", t: g.t4.f },
        { key: "4G", label: "Inward supplies on which tax is paid on reverse charge", t: g.t4.g },
        { key: "4H", label: "Sub-total (A to G)", t: g.t4.h, bold: true },
        { key: "4I", label: "Credit notes issued (minus)", t: g.t4.i },
        { key: "4J", label: "Debit notes issued (plus)", t: g.t4.j },
        { key: "4N", label: "Supplies and advances on which tax is to be paid (H - I + J)", t: g.t4.n, bold: true },
      ],
    },
    {
      title: "5 Outward supplies on which tax is not payable",
      lines: [
        { key: "5A", label: "Zero rated supply (export) without payment of tax", t: v(g.t5.a) },
        { key: "5B", label: "Supply to SEZs without payment of tax", t: v(g.t5.b) },
        { key: "5C", label: "Supplies on which tax is paid by the recipient (reverse charge)", t: v(g.t5.c) },
        { key: "5D", label: "Exempted", t: v(g.t5.d) },
        { key: "5E", label: "Nil rated", t: v(g.t5.e) },
        { key: "5F", label: "Non-GST supply", t: v(g.t5.f) },
        { key: "5G", label: "Sub-total (A to F)", t: v(g.t5.g), bold: true },
        { key: "5H", label: "Credit notes on these supplies (minus)", t: v(g.t5.h) },
        { key: "5N", label: "Supplies on which tax is not to be paid", t: v(g.t5.n), bold: true },
        { key: "5O", label: "Total turnover (4N + 5N - 4G)", t: v(g.t5.o), bold: true },
      ],
    },
    {
      title: "6 Input tax credit availed during the year",
      lines: [
        { key: "6A", label: "Total ITC availed through GSTR-3B", t: g.t6.a, bold: true },
        { key: "6B", label: "Inward supplies (other than imports and reverse charge)", t: g.t6.b },
        { key: "6C", label: "Inward supplies from unregistered persons on reverse charge", t: g.t6.c },
        { key: "6D", label: "Inward supplies from registered persons on reverse charge", t: g.t6.d },
        { key: "6E", label: "Import of goods", t: g.t6.e },
        { key: "6F", label: "Import of services", t: g.t6.f },
        { key: "6H", label: "ITC reclaimed (reversed earlier)", t: g.t6.h },
        { key: "6I", label: "Sub-total (B to H)", t: g.t6.i, bold: true },
        { key: "6J", label: "Difference (I - A)", t: g.t6.j },
        { key: "6O", label: "Total ITC availed", t: g.t6.o, bold: true },
      ],
    },
    {
      title: "7 Input tax credit reversed and ineligible",
      lines: [
        { key: "7A", label: "As per rule 37 (supplier not paid in 180 days)", t: g.t7.a },
        { key: "7C", label: "As per rules 42 and 43", t: g.t7.c },
        { key: "7E", label: "As per section 17(5)", t: g.t7.e },
        { key: "7I", label: "Total ITC reversed", t: g.t7.i, bold: true },
        { key: "7J", label: "Net ITC available for use (6O - 7I)", t: g.t7.j, bold: true },
      ],
    },
    {
      title: "8 Other ITC related information",
      lines: [{ key: "8B", label: "ITC on inward supplies from registered suppliers (6B + 6H); compare with 8A (GSTR-2B) on the portal", t: g.t8b }],
    },
  ];
}
