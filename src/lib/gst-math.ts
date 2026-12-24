// Pure GST return logic: periods, GSTR-1 tables, GSTR-3B, the order credit is set off in, GSTR-2B matching and
// the portal JSON shapes. No database here, so it can be unit tested. Data is loaded in src/lib/gst-reports.ts.

import {
  isValidGstin,
  isValidUin,
  normaliseGstin,
  round2,
  type PartyGstType,
  type Taxability,
} from "@/lib/gst";
import {
  advanceJson,
  advanceNet,
  type AdvanceRow,
  type AdvanceTables,
} from "@/lib/advances";

// ------------------------------------------------------------------ periods

export type GstPeriod = {
  kind: "month" | "quarter";
  fy: string; // "2026-27"
  /** month 1-12, or quarter 1-4 */
  index: number;
  from: Date; // UTC midnight
  to: Date; // UTC midnight, last day
  label: string;
  /** return period in portal format MMYYYY (for a quarter, its last month) */
  fp: string;
  /** the value in the page address: "12" for December, "Q3" for Oct-Dec */
  key: string;
};

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const utc = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d));

/** "2026-27" for a UTC date in that financial year */
export function fyOf(d: Date): string {
  const y = d.getUTCMonth() >= 3 ? d.getUTCFullYear() : d.getUTCFullYear() - 1;
  return `${y}-${String((y + 1) % 100).padStart(2, "0")}`;
}

const fyStart = (fy: string) => Number(fy.slice(0, 4));

/** Financial years to offer: the current one and the five before it. */
export function fyOptions(today: Date): string[] {
  const y = fyStart(fyOf(today));
  return Array.from(
    { length: 6 },
    (_, i) => `${y - i}-${String((y - i + 1) % 100).padStart(2, "0")}`,
  );
}

/** The quarter (1-4) of a calendar month (1-12) in the Indian financial year: Apr-Jun is quarter 1. */
export const quarterOfMonth = (m: number) => Math.floor(((m + 8) % 12) / 3) + 1;

export function makePeriod(fy: string, key: string): GstPeriod | null {
  if (!/^\d{4}-\d{2}$/.test(fy)) return null;
  const y = fyStart(fy);
  const q = /^Q([1-4])$/.exec(key);
  if (q) {
    const n = Number(q[1]);
    const startMonth = 3 + (n - 1) * 3; // 0-based: Apr=3
    const from = utc(y, startMonth, 1);
    const to = utc(y, startMonth + 3, 0);
    const last = to.getUTCMonth() + 1;
    const names = [0, 1, 2].map((i) =>
      MONTH_NAMES[(startMonth + i) % 12].slice(0, 3),
    );
    return {
      kind: "quarter",
      fy,
      index: n,
      from,
      to,
      label: `Quarter ${n} (${names[0]} to ${names[2]} ${to.getUTCFullYear()})`,
      fp: `${String(last).padStart(2, "0")}${to.getUTCFullYear()}`,
      key,
    };
  }
  const m = Number(key);
  if (!Number.isInteger(m) || m < 1 || m > 12) return null;
  const year = m >= 4 ? y : y + 1;
  const from = utc(year, m - 1, 1);
  const to = utc(year, m, 0);
  return {
    kind: "month",
    fy,
    index: m,
    from,
    to,
    label: `${MONTH_NAMES[m - 1]} ${year}`,
    fp: `${String(m).padStart(2, "0")}${year}`,
    key: String(m),
  };
}

/** The period from the page address; by default the month before today (the one being filed). */
export function periodFromSearch(
  sp: Record<string, string | string[] | undefined>,
  today: Date,
): GstPeriod {
  const one = (k: string) => {
    const v = sp[k];
    return Array.isArray(v) ? v[0] : v;
  };
  const prev = utc(today.getUTCFullYear(), today.getUTCMonth() - 1, 1);
  const fy = one("fy") ?? fyOf(prev);
  const key = one("p") ?? String(prev.getUTCMonth() + 1);
  return (
    makePeriod(fy, key) ??
    makePeriod(fyOf(prev), String(prev.getUTCMonth() + 1))!
  );
}

export function periodOptions(): { value: string; label: string }[] {
  const months = [4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3].map((m) => ({
    value: String(m),
    label: MONTH_NAMES[m - 1],
  }));
  const quarters = [1, 2, 3, 4].map((n) => ({
    value: `Q${n}`,
    label: `Quarter ${n} (${["Apr-Jun", "Jul-Sep", "Oct-Dec", "Jan-Mar"][n - 1]})`,
  }));
  return [...months, ...quarters];
}

/** Due dates of the returns for a period. */
export function dueDates(
  p: GstPeriod,
  composition: boolean,
): { name: string; date: Date }[] {
  const y = p.to.getUTCFullYear();
  const next = p.to.getUTCMonth() + 1; // month after the period, 0-based
  if (composition) {
    const out = [
      { name: "CMP-08 (quarterly payment)", date: utc(y, next, 18) },
    ];
    if (p.kind === "quarter" && p.index === 4)
      out.push({ name: "GSTR-4 (annual return)", date: utc(y, 3, 30) });
    return out;
  }
  if (p.kind === "quarter") {
    return [
      { name: "GSTR-1 (quarterly)", date: utc(y, next, 13) },
      {
        name: "GSTR-3B (quarterly, 22nd or 24th by state)",
        date: utc(y, next, 22),
      },
    ];
  }
  return [
    { name: "GSTR-1", date: utc(y, next, 11) },
    { name: "GSTR-3B", date: utc(y, next, 20) },
  ];
}

// ------------------------------------------------------------------ documents

export type Tax = {
  txval: number;
  iamt: number;
  camt: number;
  samt: number;
  csamt: number;
};
export const ZERO: Tax = { txval: 0, iamt: 0, camt: 0, samt: 0, csamt: 0 };
export const addTax = (a: Tax, b: Tax, sign = 1): Tax => ({
  txval: round2(a.txval + sign * b.txval),
  iamt: round2(a.iamt + sign * b.iamt),
  camt: round2(a.camt + sign * b.camt),
  samt: round2(a.samt + sign * b.samt),
  csamt: round2(a.csamt + sign * b.csamt),
});
export const taxTotal = (t: Tax) => round2(t.iamt + t.camt + t.samt + t.csamt);

export type GstLine = Tax & {
  hsn: string;
  desc: string;
  /** UQC unit code, e.g. PCS */
  uqc: string;
  unit: string;
  qty: number;
  rate: number;
  cessRate: number;
  taxability: Taxability;
  isService: boolean;
  /** the HSN or SAC description for the HSN summary (desc is the item name) */
  hsnDesc?: string;
  /** discount in percent taken off before tax (txval is after the discount) */
  discountPct?: number;
};

/** Value of a line before its discount, and the discount: the taxable value is what is left after the discount. */
export function lineDiscount(l: Pick<GstLine, "txval" | "discountPct">): {
  gross: number;
  discount: number;
} {
  const pct = l.discountPct ?? 0;
  if (pct <= 0 || pct >= 100) return { gross: l.txval, discount: 0 };
  const gross = round2(l.txval / (1 - pct / 100));
  return { gross, discount: round2(gross - l.txval) };
}

export type DocKind =
  "SALE" | "PURCHASE" | "CREDIT_NOTE" | "DEBIT_NOTE" | "EXPENSE";

export type GstDoc = Tax & {
  id: number;
  kind: DocKind;
  no: string;
  date: Date;
  partyId: number | null;
  partyName: string;
  gstin: string;
  partyType: PartyGstType;
  /** 2-digit state code of the place of supply */
  pos: string;
  reverseCharge: boolean;
  itcEligible: boolean;
  /** grand total of the document */
  total: number;
  lines: GstLine[];
  /** credit and debit notes: the original invoice, its date and the GST reason code (01 to 07) */
  refNo?: string;
  refDate?: Date;
  reasonCode?: string;
  vehicleNo?: string;
  /** export or SEZ supply without payment of IGST, under a letter of undertaking or bond */
  lut?: boolean;
  /** import of goods: bill of entry number, date and port code */
  boeNo?: string;
  boeDate?: Date;
  portCode?: string;
  /** sales: e-way bill number, when one was generated */
  ewayBillNo?: string;
};

// ------------------------------------------------------------------ union territories and special supplies

/**
 * Union territories without their own legislature charge UTGST in place of SGST (UTGST Act 2017): Chandigarh,
 * Andaman and Nicobar, Lakshadweep, Dadra and Nagar Haveli and Daman and Diu (26, and the old 25), Ladakh and
 * Other Territory. Delhi, Puducherry and Jammu and Kashmir have a legislature and charge SGST.
 */
export const UT_WITHOUT_LEGISLATURE = new Set([
  "04",
  "25",
  "26",
  "31",
  "35",
  "38",
  "97",
]);
export const isUtgstState = (code: string | null | undefined) =>
  !!code && UT_WITHOUT_LEGISLATURE.has(code);
/** "UTGST" or "SGST": the name of the state half of the tax for a business in this state. */
export const sgstLabel = (code: string | null | undefined) =>
  isUtgstState(code) ? "UTGST" : "SGST";

/** Zero rated supply (export or SEZ) on which no IGST was paid: under LUT or bond, or simply no tax charged. */
export function withoutPayment(
  d: Pick<GstDoc, "lut" | "iamt" | "camt" | "samt">,
): boolean {
  return !!d.lut || round2(d.iamt + d.camt + d.samt) === 0;
}

/** Reason codes for credit and debit notes, as on the GST portal. */
export const NOTE_REASONS = [
  { value: "01", label: "01 Sales return" },
  { value: "02", label: "02 Post sale discount" },
  { value: "03", label: "03 Deficiency in services" },
  { value: "04", label: "04 Correction in invoice" },
  { value: "05", label: "05 Change in place of supply" },
  { value: "06", label: "06 Finalisation of provisional assessment" },
  { value: "07", label: "07 Others" },
] as const;
export const noteReasonLabel = (code: string | null | undefined) =>
  NOTE_REASONS.find((r) => r.value === code)?.label ?? null;

/** Consignments above this value need an e-way bill (rule 138). */
export const EWAY_LIMIT = 50000;

/** A sale of goods worth more than Rs 50,000 that has no e-way bill number yet. Services never need one. */
export function needsEwayBill(d: {
  total: number;
  ewayBillNo?: string | null;
  lines: { isService: boolean }[];
}): boolean {
  if (d.ewayBillNo) return false;
  if (!d.lines.length || d.lines.every((l) => l.isService)) return false;
  return d.total > EWAY_LIMIT;
}

/** HSN digits the law asks for on B2B invoices: 6 above Rs 5 crore turnover in the previous year, else 4. */
export const HSN_TURNOVER_LIMIT = 5_00_00_000;
export const hsnDigitsRequired = (previousYearTurnover: number) =>
  previousYearTurnover > HSN_TURNOVER_LIMIT ? 6 : 4;

/** A party counts as registered when it has a valid GSTIN and is not a consumer or overseas. */
export function isRegistered(d: Pick<GstDoc, "gstin" | "partyType">): boolean {
  if (
    d.partyType === "OVERSEAS" ||
    d.partyType === "CONSUMER" ||
    d.partyType === "UNREGISTERED"
  )
    return false;
  // embassies and UN bodies (UIN holders) are reported with the registered buyers
  if (d.partyType === "UIN") return isValidUin(d.gstin);
  return isValidGstin(d.gstin);
}

const isTaxedLine = (l: GstLine) => l.taxability === "TAXABLE" && l.rate > 0;
/** Exports, SEZ supplies and LUT supplies: taxable lines are zero rated, never nil rated, even without tax. */
const isZeroRated = (d: Pick<GstDoc, "partyType" | "lut">) =>
  d.partyType === "OVERSEAS" || d.partyType === "SEZ" || !!d.lut;
const isInter = (d: GstDoc, sellerState: string) =>
  d.pos !== "" && sellerState !== "" && d.pos !== sellerState;

/** The 1,00,000 limit for B2C large invoices (table 5), in force since 1 Aug 2024. */
export const B2CL_LIMIT = 100000;

export type SaleTable = "B2B" | "B2CL" | "B2CS" | "EXP";

export function saleTable(d: GstDoc, sellerState: string): SaleTable {
  if (d.partyType === "OVERSEAS") return "EXP";
  if (isRegistered(d) || d.partyType === "SEZ") return "B2B";
  if (isInter(d, sellerState) && d.total > B2CL_LIMIT) return "B2CL";
  return "B2CS";
}

const lineTax = (l: GstLine): Tax => ({
  txval: l.txval,
  iamt: l.iamt,
  camt: l.camt,
  samt: l.samt,
  csamt: l.csamt,
});

/** Taxable lines of a document grouped by rate (the portal reports one row per rate). */
export function rateRows(d: GstDoc): (Tax & { rt: number })[] {
  const m = new Map<number, Tax>();
  for (const l of d.lines) {
    if (!isTaxedLine(l) && !(l.taxability === "TAXABLE" && isZeroRated(d)))
      continue;
    m.set(l.rate, addTax(m.get(l.rate) ?? ZERO, lineTax(l)));
  }
  return [...m.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([rt, t]) => ({ rt, ...t }));
}

// ------------------------------------------------------------------ GSTR-1

export type B2csRow = Tax & {
  splyTy: "INTRA" | "INTER";
  pos: string;
  rt: number;
};
export type NilRow = {
  splyTy: "INTRB2B" | "INTRAB2B" | "INTRB2C" | "INTRAB2C";
  nil: number;
  exempt: number;
  nonGst: number;
};
export type HsnRow = Tax & {
  hsn: string;
  desc: string;
  uqc: string;
  qty: number;
  rt: number;
};
export type DocRange = {
  type: string;
  from: string;
  to: string;
  total: number;
  cancelled: number;
  net: number;
};

export type Gstr1 = {
  b2b: GstDoc[];
  b2cl: GstDoc[];
  b2cs: B2csRow[];
  exp: GstDoc[];
  cdnr: GstDoc[];
  cdnur: (GstDoc & { typ: "B2CL" | "EXPWP" | "EXPWOP" })[];
  nil: NilRow[];
  hsnB2b: HsnRow[];
  hsnB2c: HsnRow[];
  docs: DocRange[];
  totals: { sales: Tax; notes: Tax; net: Tax };
  /** tables 11A (advances received) and 11B (advances adjusted), see src/lib/advances.ts */
  at?: AdvanceRow[];
  atadj?: AdvanceRow[];
};

function addHsn(map: Map<string, HsnRow>, l: GstLine, sign: number) {
  // services (SAC codes) are reported with the unit NA and no quantity
  const uqc = l.isService ? "NA" : l.uqc;
  const qty = l.isService ? 0 : l.qty;
  const key = `${l.hsn}|${uqc}|${l.rate}`;
  const prev = map.get(key) ?? {
    hsn: l.hsn,
    desc: l.hsnDesc || l.desc,
    uqc,
    qty: 0,
    rt: l.rate,
    ...ZERO,
  };
  map.set(key, {
    ...addTax(prev, lineTax(l), sign),
    hsn: prev.hsn,
    desc: prev.desc,
    uqc: prev.uqc,
    rt: prev.rt,
    qty: round2(prev.qty + sign * qty),
  });
}

/**
 * Number ranges of documents, e.g. INV/26-27/0001 to INV/26-27/0042. Numbers are compared by their trailing digits.
 * Cancelled documents are part of the range and the total, and are taken off to give the net number issued.
 */
export function docRange(
  type: string,
  numbers: string[],
  cancelledNumbers: string[] = [],
): DocRange | null {
  const issued = numbers.filter(Boolean);
  const cancelled = cancelledNumbers.filter(Boolean);
  const list = [...issued, ...cancelled];
  if (!list.length) return null;
  const tail = (s: string) => Number(/(\d+)\D*$/.exec(s)?.[1] ?? 0);
  const sorted = [...list].sort(
    (a, b) => tail(a) - tail(b) || a.localeCompare(b),
  );
  return {
    type,
    from: sorted[0],
    to: sorted[sorted.length - 1],
    total: list.length,
    cancelled: cancelled.length,
    net: issued.length,
  };
}

export function buildGstr1(
  sales: GstDoc[],
  creditNotes: GstDoc[],
  sellerState: string,
  cancelledInvoices: string[] = [],
  advances?: AdvanceTables,
): Gstr1 {
  const out: Gstr1 = {
    b2b: [],
    b2cl: [],
    b2cs: [],
    exp: [],
    cdnr: [],
    cdnur: [],
    nil: [],
    hsnB2b: [],
    hsnB2c: [],
    docs: [],
    totals: { sales: ZERO, notes: ZERO, net: ZERO },
  };
  const b2cs = new Map<string, B2csRow>();
  const nil = new Map<string, NilRow>();
  const hsnB2b = new Map<string, HsnRow>();
  const hsnB2c = new Map<string, HsnRow>();

  const nilFor = (d: GstDoc, l: GstLine, sign: number) => {
    const b2b = isRegistered(d);
    const splyTy =
      `${isInter(d, sellerState) ? "INTR" : "INTRA"}${b2b ? "B2B" : "B2C"}` as NilRow["splyTy"];
    const row = nil.get(splyTy) ?? { splyTy, nil: 0, exempt: 0, nonGst: 0 };
    if (l.taxability === "EXEMPT")
      row.exempt = round2(row.exempt + sign * l.txval);
    else if (l.taxability === "NON_GST")
      row.nonGst = round2(row.nonGst + sign * l.txval);
    else row.nil = round2(row.nil + sign * l.txval);
    nil.set(splyTy, row);
  };

  const addB2cs = (d: GstDoc, sign: number) => {
    for (const r of rateRows(d)) {
      const splyTy = isInter(d, sellerState) ? "INTER" : "INTRA";
      const key = `${splyTy}|${d.pos}|${r.rt}`;
      const prev = b2cs.get(key) ?? { splyTy, pos: d.pos, rt: r.rt, ...ZERO };
      b2cs.set(key, {
        ...addTax(prev, r, sign),
        splyTy: prev.splyTy,
        pos: prev.pos,
        rt: prev.rt,
      });
    }
  };

  for (const d of sales) {
    const table = saleTable(d, sellerState);
    if (table === "B2B") out.b2b.push(d);
    else if (table === "B2CL") out.b2cl.push(d);
    else if (table === "EXP") out.exp.push(d);
    else addB2cs(d, 1);
    for (const l of d.lines) {
      if (
        table !== "EXP" &&
        !isTaxedLine(l) &&
        !(isZeroRated(d) && l.taxability === "TAXABLE")
      )
        nilFor(d, l, 1);
      addHsn(table === "B2B" ? hsnB2b : hsnB2c, l, 1);
    }
    out.totals.sales = addTax(out.totals.sales, d);
  }

  for (const n of creditNotes) {
    if (isRegistered(n) || n.partyType === "SEZ") out.cdnr.push(n);
    else if (n.partyType === "OVERSEAS")
      out.cdnur.push({ ...n, typ: withoutPayment(n) ? "EXPWOP" : "EXPWP" });
    else if (isInter(n, sellerState) && n.total > B2CL_LIMIT)
      out.cdnur.push({ ...n, typ: "B2CL" });
    else addB2cs(n, -1); // small B2C credit notes reduce the B2C summary
    for (const l of n.lines) {
      if (
        n.partyType !== "OVERSEAS" &&
        !isTaxedLine(l) &&
        !(isZeroRated(n) && l.taxability === "TAXABLE")
      )
        nilFor(n, l, -1);
      addHsn(isRegistered(n) ? hsnB2b : hsnB2c, l, -1);
    }
    out.totals.notes = addTax(out.totals.notes, n);
  }

  out.b2cs = [...b2cs.values()]
    .filter((r) => r.txval !== 0 || taxTotal(r) !== 0)
    .sort((a, b) => a.pos.localeCompare(b.pos) || a.rt - b.rt);
  out.nil = [...nil.values()];
  out.hsnB2b = [...hsnB2b.values()].sort(
    (a, b) => a.hsn.localeCompare(b.hsn) || a.rt - b.rt,
  );
  out.hsnB2c = [...hsnB2c.values()].sort(
    (a, b) => a.hsn.localeCompare(b.hsn) || a.rt - b.rt,
  );
  out.docs = [
    docRange(
      "Invoices for outward supply",
      sales.map((s) => s.no),
      cancelledInvoices,
    ),
    docRange(
      "Credit note",
      creditNotes.map((n) => n.no),
    ),
  ].filter((x): x is DocRange => !!x);
  out.totals.net = addTax(out.totals.sales, out.totals.notes, -1);
  out.at = advances?.at ?? [];
  out.atadj = advances?.atadj ?? [];
  return out;
}

// ------------------------------------------------------------------ portal JSON helpers

/** dd-mm-yyyy, the GSTR-1 date format */
export function portalDate(d: Date): string {
  return `${String(d.getUTCDate()).padStart(2, "0")}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${d.getUTCFullYear()}`;
}

/** dd/mm/yyyy, the e-invoice and e-way bill date format */
export function slashDate(d: Date): string {
  return portalDate(d).replaceAll("-", "/");
}

const itemNum = (rt: number) => Math.round(rt * 100) + 1;

function invTyp(d: GstDoc): string {
  if (d.partyType === "SEZ") return withoutPayment(d) ? "SEWOP" : "SEWP";
  return "R";
}

export function gstr1Json(g: Gstr1, gstin: string, fp: string) {
  const byCtin = <T>(docs: GstDoc[], fn: (d: GstDoc) => T) => {
    const m = new Map<string, T[]>();
    for (const d of docs) {
      const k = normaliseGstin(d.gstin);
      m.set(k, [...(m.get(k) ?? []), fn(d)]);
    }
    return [...m.entries()];
  };
  const itms = (d: GstDoc, withCs = true) =>
    rateRows(d).map((r) => ({
      num: itemNum(r.rt),
      itm_det: withCs
        ? {
            rt: r.rt,
            txval: r.txval,
            iamt: r.iamt,
            camt: r.camt,
            samt: r.samt,
            csamt: r.csamt,
          }
        : { rt: r.rt, txval: r.txval, iamt: r.iamt, csamt: r.csamt },
    }));
  const hsnRow = (h: HsnRow, i: number) => ({
    num: i + 1,
    hsn_sc: h.hsn,
    desc: h.desc.slice(0, 30),
    uqc: h.uqc,
    qty: h.qty,
    rt: h.rt,
    txval: h.txval,
    iamt: h.iamt,
    camt: h.camt,
    samt: h.samt,
    csamt: h.csamt,
  });

  const b2clByPos = new Map<string, GstDoc[]>();
  for (const d of g.b2cl)
    b2clByPos.set(d.pos, [...(b2clByPos.get(d.pos) ?? []), d]);
  const expBy = (pay: boolean) =>
    g.exp.filter((d) => !withoutPayment(d) === pay);

  return {
    gstin,
    fp,
    version: "GST3.2.1",
    hash: "hash",
    b2b: byCtin(g.b2b, (d) => ({
      inum: d.no,
      idt: portalDate(d.date),
      val: d.total,
      pos: d.pos,
      rchrg: d.reverseCharge ? "Y" : "N",
      inv_typ: invTyp(d),
      itms: itms(d),
    })).map(([ctin, inv]) => ({ ctin, inv })),
    b2cl: [...b2clByPos.entries()].map(([pos, docs]) => ({
      pos,
      inv: docs.map((d) => ({
        inum: d.no,
        idt: portalDate(d.date),
        val: d.total,
        itms: itms(d, false),
      })),
    })),
    b2cs: g.b2cs.map((r) => ({
      sply_ty: r.splyTy,
      pos: r.pos,
      typ: "OE",
      rt: r.rt,
      txval: r.txval,
      iamt: r.iamt,
      camt: r.camt,
      samt: r.samt,
      csamt: r.csamt,
    })),
    cdnr: byCtin(g.cdnr, (d) => ({
      ntty: "C",
      nt_num: d.no,
      nt_dt: portalDate(d.date),
      val: d.total,
      pos: d.pos,
      rchrg: "N",
      inv_typ: invTyp(d),
      itms: itms(d),
    })).map(([ctin, nt]) => ({ ctin, nt })),
    cdnur: g.cdnur.map((d) => ({
      typ: d.typ,
      ntty: "C",
      nt_num: d.no,
      nt_dt: portalDate(d.date),
      val: d.total,
      ...(d.typ === "B2CL" ? { pos: d.pos } : {}),
      itms: itms(d, false),
    })),
    exp: (["WPAY", "WOPAY"] as const)
      .map((t) => ({
        exp_typ: t,
        inv: expBy(t === "WPAY").map((d) => ({
          inum: d.no,
          idt: portalDate(d.date),
          val: d.total,
          itms: rateRows(d).map((r) => ({
            rt: r.rt,
            txval: r.txval,
            iamt: r.iamt,
            csamt: r.csamt,
          })),
        })),
      }))
      .filter((e) => e.inv.length),
    nil: {
      inv: g.nil.map((n) => ({
        sply_ty: n.splyTy,
        nil_amt: n.nil,
        expt_amt: n.exempt,
        ngsup_amt: n.nonGst,
      })),
    },
    ...(g.at?.length ? { at: advanceJson(g.at) } : {}),
    ...(g.atadj?.length ? { txpd: advanceJson(g.atadj) } : {}),
    hsn: { hsn_b2b: g.hsnB2b.map(hsnRow), hsn_b2c: g.hsnB2c.map(hsnRow) },
    doc_issue: {
      doc_det: g.docs.map((r, i) => ({
        doc_num: r.type.startsWith("Invoices") ? 1 : 5,
        doc_typ: r.type,
        docs: [
          {
            num: i + 1,
            from: r.from,
            to: r.to,
            totnum: r.total,
            cancel: r.cancelled,
            net_issue: r.net,
          },
        ],
      })),
    },
  };
}

// ------------------------------------------------------------------ GSTR-3B

export type Heads = { i: number; c: number; s: number; cs: number };
export const NO_HEADS: Heads = { i: 0, c: 0, s: 0, cs: 0 };
const headsOf = (t: Tax): Heads => ({
  i: t.iamt,
  c: t.camt,
  s: t.samt,
  cs: t.csamt,
});

export type SetOff = {
  liability: Heads;
  credit: Heads;
  /** credit of each head (rows) used against each head (columns) */
  used: { from: keyof Heads; to: keyof Heads; amount: number }[];
  /** paid in cash for forward charge, per head */
  cash: Heads;
  /** credit left to carry forward */
  balance: Heads;
};

/**
 * Sets input tax credit off against tax payable in the order the law requires (section 49 and rule 88A):
 * IGST credit is used first, against IGST, then CGST, then SGST. Then CGST credit against CGST and then IGST,
 * SGST credit against SGST and then IGST. CGST and SGST credit can never be used against each other. Cess only
 * against cess.
 */
export function setOff(liability: Heads, credit: Heads): SetOff {
  const L = { ...liability };
  const C = { ...credit };
  const used: SetOff["used"] = [];
  const apply = (from: keyof Heads, to: keyof Heads) => {
    const amount = round2(Math.min(C[from], L[to]));
    if (amount <= 0) return;
    C[from] = round2(C[from] - amount);
    L[to] = round2(L[to] - amount);
    used.push({ from, to, amount });
  };
  apply("i", "i");
  apply("i", "c");
  apply("i", "s");
  apply("c", "c");
  apply("c", "i");
  apply("s", "s");
  apply("s", "i");
  apply("cs", "cs");
  return { liability, credit, used, cash: L, balance: C };
}

export type Gstr3b = {
  /** 3.1 (a) outward taxable supplies other than zero rated, nil and exempt */
  a: Tax;
  /** 3.1 (b) zero rated (exports and SEZ) */
  b: Tax;
  /** 3.1 (c) nil rated and exempt */
  c: Tax;
  /** 3.1 (d) inward supplies liable to reverse charge */
  d: Tax;
  /** 3.1 (e) non-GST outward */
  e: Tax;
  /** 3.2 inter-state supplies to unregistered, composition and UIN holders, by place of supply */
  interUnreg: { pos: string; txval: number; iamt: number }[];
  interComp: { pos: string; txval: number; iamt: number }[];
  /** 4 (A)(1) import of goods, 4 (A)(2) import of services */
  itcImport: Tax;
  itcImportServices: Tax;
  itcReverse: Tax;
  itcOther: Tax;
  /** 4 (B)(1) reversed as ineligible (section 17(5)) */
  itcReversed: Tax;
  itcNet: Tax;
  /** 5: inward exempt, nil and composition supplies, and non-GST */
  inwardExempt: { inter: number; intra: number };
  inwardNonGst: { inter: number; intra: number };
  setOff: SetOff;
  /** reverse charge tax, always paid in cash */
  reverseChargeCash: Heads;
};

export function buildGstr3b(
  input: {
    sales: GstDoc[];
    creditNotes: GstDoc[];
    purchases: GstDoc[];
    debitNotes: GstDoc[];
    expenses: GstDoc[];
    advances?: AdvanceTables;
  },
  sellerState: string,
): Gstr3b {
  let a = ZERO,
    b = ZERO,
    c = ZERO,
    d = ZERO,
    e = ZERO;
  const unreg = new Map<string, { pos: string; txval: number; iamt: number }>();
  const comp = new Map<string, { pos: string; txval: number; iamt: number }>();

  const outward = (doc: GstDoc, sign: number) => {
    const zeroRated = isZeroRated(doc);
    for (const l of doc.lines) {
      const t = lineTax(l);
      if (l.taxability === "NON_GST")
        e = addTax(e, { ...ZERO, txval: l.txval }, sign);
      else if (zeroRated && l.taxability === "TAXABLE") b = addTax(b, t, sign);
      else if (!isTaxedLine(l))
        c = addTax(c, { ...ZERO, txval: l.txval }, sign);
      else a = addTax(a, t, sign);
    }
    if (isInter(doc, sellerState) && !zeroRated) {
      const target =
        doc.partyType === "COMPOSITION"
          ? comp
          : isRegistered(doc)
            ? null
            : unreg;
      if (target) {
        const taxed = doc.lines.filter(isTaxedLine);
        const txval = round2(taxed.reduce((s, l) => s + l.txval, 0));
        const iamt = round2(taxed.reduce((s, l) => s + l.iamt, 0));
        const prev = target.get(doc.pos) ?? { pos: doc.pos, txval: 0, iamt: 0 };
        target.set(doc.pos, {
          pos: doc.pos,
          txval: round2(prev.txval + sign * txval),
          iamt: round2(prev.iamt + sign * iamt),
        });
      }
    }
  };
  for (const s of input.sales) outward(s, 1);
  for (const n of input.creditNotes) outward(n, -1);

  let itcImport = ZERO,
    itcImportServices = ZERO,
    itcReverse = ZERO,
    itcOther = ZERO,
    itcReversed = ZERO;
  const inwardExempt = { inter: 0, intra: 0 };
  const inwardNonGst = { inter: 0, intra: 0 };

  const inward = (doc: GstDoc, sign: number) => {
    const inter = isInter(doc, sellerState);
    for (const l of doc.lines) {
      if (l.taxability === "NON_GST")
        inwardNonGst[inter ? "inter" : "intra"] = round2(
          inwardNonGst[inter ? "inter" : "intra"] + sign * l.txval,
        );
      else if (!isTaxedLine(l) || doc.partyType === "COMPOSITION")
        inwardExempt[inter ? "inter" : "intra"] = round2(
          inwardExempt[inter ? "inter" : "intra"] + sign * l.txval,
        );
    }
    const tax: Tax = {
      txval: doc.txval,
      iamt: doc.iamt,
      camt: doc.camt,
      samt: doc.samt,
      csamt: doc.csamt,
    };
    const importOfServices =
      doc.partyType === "OVERSEAS" &&
      !doc.boeNo &&
      doc.lines.length > 0 &&
      doc.lines.every((l) => l.isService);
    if (importOfServices) {
      // import of services is always taxed under reverse charge: 3.1 (d) liability and 4 (A)(2) credit
      d = addTax(d, tax, sign);
      itcImportServices = addTax(itcImportServices, { ...tax, txval: 0 }, sign);
    } else if (doc.partyType === "OVERSEAS")
      itcImport = addTax(itcImport, { ...tax, txval: 0 }, sign);
    else if (doc.reverseCharge) {
      d = addTax(d, tax, sign);
      itcReverse = addTax(itcReverse, { ...tax, txval: 0 }, sign);
    } else itcOther = addTax(itcOther, { ...tax, txval: 0 }, sign);
    if (!doc.itcEligible)
      itcReversed = addTax(itcReversed, { ...tax, txval: 0 }, sign);
  };
  for (const p of input.purchases) inward(p, 1);
  for (const x of input.expenses) inward(x, 1);
  for (const n of input.debitNotes) inward(n, -1);

  const itcAvailable = addTax(
    addTax(addTax(itcImport, itcImportServices), itcReverse),
    itcOther,
  );
  const itcNet = addTax(itcAvailable, itcReversed, -1);
  // 3.1(a) includes tax on advances received (table 11A) less advances adjusted (table 11B)
  if (input.advances) a = addTax(a, advanceNet(input.advances));
  const liability = headsOf(addTax(a, b));
  const credit = headsOf(itcNet);
  const pos = (h: Heads): Heads => ({
    i: Math.max(0, h.i),
    c: Math.max(0, h.c),
    s: Math.max(0, h.s),
    cs: Math.max(0, h.cs),
  });

  return {
    a,
    b,
    c,
    d,
    e,
    interUnreg: [...unreg.values()].filter((r) => r.txval !== 0),
    interComp: [...comp.values()].filter((r) => r.txval !== 0),
    itcImport,
    itcImportServices,
    itcReverse,
    itcOther,
    itcReversed,
    itcNet,
    inwardExempt,
    inwardNonGst,
    setOff: setOff(pos(liability), pos(credit)),
    reverseChargeCash: headsOf(d),
  };
}

export function gstr3bJson(r: Gstr3b, gstin: string, fp: string) {
  const t = (x: Tax) => ({
    txval: x.txval,
    iamt: x.iamt,
    camt: x.camt,
    samt: x.samt,
    csamt: x.csamt,
  });
  const itc = (x: Tax) => ({
    iamt: x.iamt,
    camt: x.camt,
    samt: x.samt,
    csamt: x.csamt,
  });
  const z = { iamt: 0, camt: 0, samt: 0, csamt: 0 };
  return {
    gstin,
    ret_period: fp,
    sup_details: {
      osup_det: t(r.a),
      osup_zero: { txval: r.b.txval, iamt: r.b.iamt, csamt: r.b.csamt },
      osup_nil_exmp: { txval: r.c.txval },
      isup_rev: t(r.d),
      osup_nongst: { txval: r.e.txval },
    },
    inter_sup: {
      unreg_details: r.interUnreg.map((x) => ({
        pos: x.pos,
        txval: x.txval,
        iamt: x.iamt,
      })),
      comp_details: r.interComp.map((x) => ({
        pos: x.pos,
        txval: x.txval,
        iamt: x.iamt,
      })),
      uin_details: [],
    },
    itc_elg: {
      itc_avl: [
        { ty: "IMPG", ...itc(r.itcImport) },
        { ty: "IMPS", ...itc(r.itcImportServices) },
        { ty: "ISRC", ...itc(r.itcReverse) },
        { ty: "ISD", ...z },
        { ty: "OTH", ...itc(r.itcOther) },
      ],
      itc_rev: [
        { ty: "RUL", ...itc(r.itcReversed) },
        { ty: "OTH", ...z },
      ],
      itc_net: itc(r.itcNet),
      itc_inelg: [
        { ty: "RUL", ...z },
        { ty: "OTH", ...z },
      ],
    },
    inward_sup: {
      isup_details: [
        { ty: "GST", inter: r.inwardExempt.inter, intra: r.inwardExempt.intra },
        {
          ty: "NONGST",
          inter: r.inwardNonGst.inter,
          intra: r.inwardNonGst.intra,
        },
      ],
    },
  };
}

// ------------------------------------------------------------------ composition

export const COMPOSITION_RATES = [
  { value: "1", label: "1% (traders and manufacturers other than below)" },
  { value: "2", label: "2% (manufacturers, old rate)" },
  { value: "5", label: "5% (restaurants)" },
  { value: "6", label: "6% (service providers)" },
];

/** CMP-08: tax on the period's outward turnover at the composition rate, half CGST half SGST, plus reverse charge. */
export function cmp08(
  sales: GstDoc[],
  creditNotes: GstDoc[],
  purchases: GstDoc[],
  ratePct: number,
) {
  const turnover = round2(
    sales.reduce((s, d) => s + d.txval, 0) -
      creditNotes.reduce((s, d) => s + d.txval, 0),
  );
  const tax = round2((turnover * ratePct) / 100);
  const cgst = round2(tax / 2);
  const sgst = round2(tax - cgst);
  const rc = purchases
    .filter((p) => p.reverseCharge)
    .reduce((s, p) => addTax(s, p), ZERO);
  return {
    turnover,
    rate: ratePct,
    cgst,
    sgst,
    reverseCharge: rc,
    totalPayable: round2(cgst + sgst + taxTotal(rc)),
  };
}

// ------------------------------------------------------------------ GSTR-2B reconciliation

export type TwoBInvoice = {
  ctin: string;
  supplier: string;
  inum: string;
  date: Date | null;
  val: number;
  txval: number;
  iamt: number;
  camt: number;
  samt: number;
  csamt: number;
};

const num = (v: unknown) => (typeof v === "number" ? v : Number(v) || 0);

function parseDmy(s: unknown): Date | null {
  const m = /^(\d{2})-(\d{2})-(\d{4})$/.exec(String(s ?? ""));
  return m ? utc(Number(m[3]), Number(m[2]) - 1, Number(m[1])) : null;
}

/** Reads the B2B invoices from a GSTR-2B JSON file downloaded from the GST portal. */
export function parse2b(json: unknown): {
  gstin: string;
  period: string;
  invoices: TwoBInvoice[];
} {
  const root = (json ?? {}) as Record<string, unknown>;
  const data = ((root.data as Record<string, unknown>) ?? root) as Record<
    string,
    unknown
  >;
  const docdata = (data.docdata ?? {}) as Record<string, unknown>;
  const b2b = Array.isArray(docdata.b2b)
    ? (docdata.b2b as Record<string, unknown>[])
    : [];
  const invoices: TwoBInvoice[] = [];
  for (const sup of b2b) {
    const inv = Array.isArray(sup.inv)
      ? (sup.inv as Record<string, unknown>[])
      : [];
    for (const i of inv) {
      const items = Array.isArray(i.items)
        ? (i.items as Record<string, unknown>[])
        : [];
      const sum = (k: string) =>
        round2(items.reduce((s, it) => s + num(it[k]), 0));
      invoices.push({
        ctin: normaliseGstin(String(sup.ctin ?? "")),
        supplier: String(sup.trdnm ?? ""),
        inum: String(i.inum ?? ""),
        date: parseDmy(i.dt),
        val: num(i.val),
        txval: sum("txval"),
        iamt: sum("igst"),
        camt: sum("cgst"),
        samt: sum("sgst"),
        csamt: sum("cess"),
      });
    }
  }
  return {
    gstin: String(data.gstin ?? ""),
    period: String(data.rtnprd ?? ""),
    invoices,
  };
}

/** Invoice numbers are matched without spaces, slashes, dashes or leading zeros, and without case. */
export const normInvoice = (s: string) =>
  s
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .replace(/^0+/, "");

export type BookInvoice = {
  id: number;
  ctin: string;
  supplier: string;
  inum: string;
  date: Date;
  val: number;
  txval: number;
  iamt: number;
  camt: number;
  samt: number;
  csamt: number;
};

export type RecoRow = {
  status: "MATCHED" | "MISMATCH" | "ONLY_2B" | "ONLY_BOOKS";
  ctin: string;
  supplier: string;
  inum: string;
  date: Date | null;
  books?: BookInvoice;
  twoB?: TwoBInvoice;
  /** 2B minus books, for mismatches */
  diff?: { txval: number; tax: number };
  note?: string;
};

/** Matches the 2B invoices with the purchases in the books by supplier GSTIN and invoice number. */
export function reconcile(
  books: BookInvoice[],
  twoB: TwoBInvoice[],
  tolerance = 1,
): RecoRow[] {
  const rows: RecoRow[] = [];
  const pool = new Map<string, BookInvoice[]>();
  for (const b of books) {
    const k = `${normaliseGstin(b.ctin)}|${normInvoice(b.inum)}`;
    pool.set(k, [...(pool.get(k) ?? []), b]);
  }
  for (const t of twoB) {
    const k = `${t.ctin}|${normInvoice(t.inum)}`;
    const list = pool.get(k);
    const b = list?.shift();
    if (!b) {
      rows.push({
        status: "ONLY_2B",
        ctin: t.ctin,
        supplier: t.supplier,
        inum: t.inum,
        date: t.date,
        twoB: t,
      });
      continue;
    }
    const taxB = round2(b.iamt + b.camt + b.samt + b.csamt);
    const taxT = round2(t.iamt + t.camt + t.samt + t.csamt);
    const dTx = round2(t.txval - b.txval);
    const dTax = round2(taxT - taxB);
    const sameDate = !t.date || t.date.getTime() === b.date.getTime();
    const ok = Math.abs(dTx) <= tolerance && Math.abs(dTax) <= tolerance;
    rows.push({
      status: ok && sameDate ? "MATCHED" : "MISMATCH",
      ctin: t.ctin,
      supplier: t.supplier || b.supplier,
      inum: t.inum,
      date: t.date ?? b.date,
      books: b,
      twoB: t,
      diff: { txval: dTx, tax: dTax },
      note: ok
        ? sameDate
          ? undefined
          : "Date differs"
        : "Amount or tax differs",
    });
  }
  for (const list of pool.values())
    for (const b of list)
      rows.push({
        status: "ONLY_BOOKS",
        ctin: b.ctin,
        supplier: b.supplier,
        inum: b.inum,
        date: b.date,
        books: b,
      });
  const order = { MISMATCH: 0, ONLY_2B: 1, ONLY_BOOKS: 2, MATCHED: 3 };
  return rows.sort(
    (x, y) =>
      order[x.status] - order[y.status] || x.supplier.localeCompare(y.supplier),
  );
}

// ------------------------------------------------------------------ units

const UQC: Record<string, string> = {
  pcs: "PCS",
  pc: "PCS",
  piece: "PCS",
  pieces: "PCS",
  nos: "NOS",
  no: "NOS",
  number: "NOS",
  kg: "KGS",
  kgs: "KGS",
  kilogram: "KGS",
  g: "GMS",
  gm: "GMS",
  gms: "GMS",
  gram: "GMS",
  ton: "TON",
  tonne: "TON",
  mt: "MTS",
  quintal: "QTL",
  qtl: "QTL",
  l: "LTR",
  ltr: "LTR",
  litre: "LTR",
  liter: "LTR",
  ml: "MLT",
  m: "MTR",
  mtr: "MTR",
  meter: "MTR",
  metre: "MTR",
  ft: "OTH",
  box: "BOX",
  boxes: "BOX",
  bag: "BAG",
  bags: "BAG",
  bundle: "BDL",
  bdl: "BDL",
  roll: "ROL",
  rolls: "ROL",
  set: "SET",
  sets: "SET",
  pair: "PRS",
  pairs: "PRS",
  dozen: "DOZ",
  doz: "DOZ",
  packet: "PAC",
  pack: "PAC",
  pkt: "PAC",
  bottle: "BTL",
  btl: "BTL",
  can: "CAN",
  carton: "CTN",
  ctn: "CTN",
  sqft: "SQF",
  "sq ft": "SQF",
  sqm: "SQM",
  "sq m": "SQM",
  unit: "UNT",
  units: "UNT",
  trip: "OTH",
};

/** The GST unit code (UQC) for a unit name. Unknown units are reported as OTH (others). */
export function uqcOf(unit: string): string {
  const u = unit.trim().toLowerCase();
  if (/^[A-Z]{3}$/.test(unit.trim())) return unit.trim();
  return UQC[u] ?? "OTH";
}

/** SAC codes for services start with 99. */
export const isServiceCode = (hsn: string) => hsn.startsWith("99");

// ------------------------------------------------------------------ e-invoice and e-way bill

export type Seller = {
  gstin: string;
  legalName: string;
  tradeName: string;
  address: string;
  city: string;
  pincode: string;
  state: string;
  phone: string;
  email: string;
};

const pin = (s: string | null | undefined) =>
  Number(/\d{6}/.exec(s ?? "")?.[0] ?? 0);

export function einvoiceJson(
  d: GstDoc,
  seller: Seller,
  buyer: { address: string; city: string; pincode: string },
) {
  const supTyp =
    d.partyType === "SEZ"
      ? withoutPayment(d)
        ? "SEZWOP"
        : "SEZWP"
      : d.partyType === "OVERSEAS"
        ? withoutPayment(d)
          ? "EXPWOP"
          : "EXPWP"
        : "B2B";
  const overseas = d.partyType === "OVERSEAS";
  const roundOff = round2(
    d.total - (d.txval + d.iamt + d.camt + d.samt + d.csamt),
  );
  return {
    Version: "1.1",
    TranDtls: {
      TaxSch: "GST",
      SupTyp: supTyp,
      RegRev: d.reverseCharge ? "Y" : "N",
      IgstOnIntra: "N",
    },
    DocDtls: { Typ: "INV", No: d.no, Dt: slashDate(d.date) },
    SellerDtls: {
      Gstin: seller.gstin,
      LglNm: seller.legalName || seller.tradeName,
      TrdNm: seller.tradeName,
      Addr1: (seller.address || seller.city || "-").slice(0, 100),
      Loc: (seller.city || seller.address || "-").slice(0, 50),
      Pin: pin(seller.pincode) || pin(seller.address),
      Stcd: seller.state,
      ...(seller.phone
        ? { Ph: seller.phone.replace(/\D/g, "").slice(-12) }
        : {}),
      ...(seller.email ? { Em: seller.email } : {}),
    },
    BuyerDtls: {
      Gstin: overseas ? "URP" : d.gstin,
      LglNm: d.partyName,
      Pos: overseas ? "96" : d.pos,
      Addr1: (buyer.address || buyer.city || "-").slice(0, 100),
      Loc: (buyer.city || "-").slice(0, 50),
      Pin: overseas ? 999999 : pin(buyer.pincode) || pin(buyer.address),
      Stcd: overseas ? "96" : d.gstin.slice(0, 2) || d.pos,
    },
    ItemList: d.lines.map((l, i) => {
      const { gross, discount } = lineDiscount(l);
      return {
        SlNo: String(i + 1),
        IsServc: l.isService ? "Y" : "N",
        PrdDesc: l.desc,
        HsnCd: l.hsn,
        Qty: l.qty,
        Unit: l.uqc,
        UnitPrice: l.qty ? round2(gross / l.qty) : gross,
        TotAmt: gross,
        Discount: discount,
        AssAmt: l.txval,
        GstRt: l.rate,
        IgstAmt: l.iamt,
        CgstAmt: l.camt,
        SgstAmt: l.samt,
        CesRt: l.cessRate,
        CesAmt: l.csamt,
        TotItemVal: round2(l.txval + l.iamt + l.camt + l.samt + l.csamt),
      };
    }),
    ValDtls: {
      AssVal: d.txval,
      CgstVal: d.camt,
      SgstVal: d.samt,
      IgstVal: d.iamt,
      CesVal: d.csamt,
      RndOffAmt: roundOff,
      TotInvVal: d.total,
    },
  };
}

export function ewayBillJson(
  d: GstDoc,
  seller: Seller,
  buyer: { address: string; city: string; pincode: string },
  distanceKm: number,
) {
  const overseas = d.partyType === "OVERSEAS";
  return {
    version: "1.0.0621",
    billLists: [
      {
        userGstin: seller.gstin,
        supplyType: "O",
        subSupplyType: overseas ? 3 : 1,
        subSupplyDesc: "",
        docType: "INV",
        docNo: d.no,
        docDate: slashDate(d.date),
        transType: 1,
        fromGstin: seller.gstin,
        fromTrdName: seller.legalName || seller.tradeName,
        fromAddr1: (seller.address || "-").slice(0, 120),
        fromAddr2: "",
        fromPlace: seller.city || "-",
        fromPincode: pin(seller.pincode) || pin(seller.address),
        fromStateCode: Number(seller.state),
        actualFromStateCode: Number(seller.state),
        toGstin: overseas || !d.gstin ? "URP" : d.gstin,
        toTrdName: d.partyName,
        toAddr1: (buyer.address || "-").slice(0, 120),
        toAddr2: "",
        toPlace: buyer.city || "-",
        toPincode: overseas ? 999999 : pin(buyer.pincode) || pin(buyer.address),
        toStateCode: overseas ? 99 : Number(d.pos || seller.state),
        actualToStateCode: overseas ? 99 : Number(d.pos || seller.state),
        totalValue: d.txval,
        cgstValue: d.camt,
        sgstValue: d.samt,
        igstValue: d.iamt,
        cessValue: d.csamt,
        cessNonAdvolValue: 0,
        otherValue: round2(
          d.total - (d.txval + d.iamt + d.camt + d.samt + d.csamt),
        ),
        totInvValue: d.total,
        transMode: 1,
        transDistance: distanceKm,
        transporterName: "",
        transporterId: "",
        transDocNo: "",
        transDocDate: "",
        vehicleNo: (d.vehicleNo ?? "")
          .replace(/[^A-Za-z0-9]/g, "")
          .toUpperCase(),
        vehicleType: "R",
        mainHsnCode: Number(
          d.lines.slice().sort((a, b) => b.txval - a.txval)[0]?.hsn || 0,
        ),
        itemList: d.lines.map((l, i) => ({
          itemNo: i + 1,
          productName: l.desc,
          productDesc: l.desc,
          hsnCode: Number(l.hsn || 0),
          quantity: l.qty,
          qtyUnit: l.uqc,
          taxableAmount: l.txval,
          sgstRate: l.samt ? l.rate / 2 : 0,
          cgstRate: l.camt ? l.rate / 2 : 0,
          igstRate: l.iamt ? l.rate : 0,
          cessRate: l.cessRate,
          cessNonAdvol: 0,
        })),
      },
    ],
  };
}

// ------------------------------------------------------------------ registers

export type RegisterRow = {
  date: Date;
  kind: DocKind;
  no: string;
  party: string;
  gstin: string;
  txval: number;
  output: number;
  input: number;
  balance: number;
};

const KIND_LABEL: Record<DocKind, string> = {
  SALE: "Sale",
  CREDIT_NOTE: "Credit note",
  PURCHASE: "Purchase",
  DEBIT_NOTE: "Debit note",
  EXPENSE: "Expense",
};
export const kindLabel = (k: DocKind) => KIND_LABEL[k];

/** Output and input tax by date, with the running balance (positive = tax payable). */
export function taxRegister(data: {
  sales: GstDoc[];
  creditNotes: GstDoc[];
  purchases: GstDoc[];
  debitNotes: GstDoc[];
  expenses: GstDoc[];
}): RegisterRow[] {
  const all = [
    ...data.sales.map((d) => ({ d, out: 1, inp: 0 })),
    ...data.creditNotes.map((d) => ({ d, out: -1, inp: 0 })),
    ...data.purchases.map((d) => ({ d, out: 0, inp: d.itcEligible ? 1 : 0 })),
    ...data.expenses.map((d) => ({ d, out: 0, inp: d.itcEligible ? 1 : 0 })),
    ...data.debitNotes.map((d) => ({ d, out: 0, inp: -1 })),
  ].sort((a, b) => a.d.date.getTime() - b.d.date.getTime() || a.d.id - b.d.id);
  let balance = 0;
  return all.map(({ d, out, inp }) => {
    const tax = taxTotal(d);
    const output = round2(out * tax);
    const input = round2(inp * tax);
    balance = round2(balance + output - input);
    return {
      date: d.date,
      kind: d.kind,
      no: d.no,
      party: d.partyName,
      gstin: d.gstin,
      txval: round2((out || inp || (d.kind === "PURCHASE" ? 1 : 0)) * d.txval),
      output,
      input,
      balance,
    };
  });
}

export type PartyGstRow = Tax & { party: string; gstin: string; docs: number };

/** Taxable value and tax per party; notes are taken off. */
export function partyRegister(docs: GstDoc[], notes: GstDoc[]): PartyGstRow[] {
  const m = new Map<string, PartyGstRow>();
  const add = (d: GstDoc, sign: number) => {
    const key = `${d.partyId ?? d.partyName}`;
    const prev = m.get(key) ?? {
      party: d.partyName,
      gstin: d.gstin,
      docs: 0,
      ...ZERO,
    };
    m.set(key, {
      ...addTax(prev, d, sign),
      party: prev.party,
      gstin: prev.gstin,
      docs: prev.docs + 1,
    });
  };
  for (const d of docs) add(d, 1);
  for (const n of notes) add(n, -1);
  return [...m.values()].sort((a, b) => b.txval - a.txval);
}
