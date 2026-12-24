import { describe, expect, it } from "vitest";
import {
  assertNotFiled,
  coveringCodes,
  daysLate,
  dueDateOf,
  isPeriodFiled,
  isValidPeriodFor,
  lateFee,
  lateInterest,
  markAmendment,
  monthCode,
  parsePeriodCode,
  periodChoices,
  quarterCode,
} from "@/lib/gst-filing";
import { amendmentsJson, buildAmendments, iffJson, isIffMonth, type AmendedDoc } from "@/lib/gst-amend";
import { parse2a } from "@/lib/gst-2a";
import { applyItcAdjustments, billStatus, patchGstr3bJson, rule42, rule43, splitByHeads, type Bill } from "@/lib/gst-itc";
import { buildGstr9, buildGstr9c, fyMonths, gstr9Lines } from "@/lib/gst-annual";
import { buildGstr1, buildGstr3b, gstr3bJson, isRegistered, ZERO, type GstDoc, type GstLine } from "@/lib/gst-math";
import { isValidUin } from "@/lib/gst";

const utc = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d));
const iso = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);
const SELLER = "24";
const GSTIN = "27AAPFU0939F1ZV";

function line(txval: number, rate: number, inter: boolean, extra: Partial<GstLine> = {}): GstLine {
  const tax = Math.round(txval * rate) / 100;
  return { hsn: "8539", desc: "LED Bulb", uqc: "PCS", unit: "Pcs", qty: 10, rate, cessRate: 0, taxability: "TAXABLE", isService: false, txval, iamt: inter ? tax : 0, camt: inter ? 0 : tax / 2, samt: inter ? 0 : tax / 2, csamt: 0, ...extra };
}

function doc(p: Partial<GstDoc> & { lines: GstLine[] }): GstDoc {
  const sum = (k: "txval" | "iamt" | "camt" | "samt" | "csamt") => p.lines.reduce((s, l) => s + l[k], 0);
  const t = { txval: sum("txval"), iamt: sum("iamt"), camt: sum("camt"), samt: sum("samt"), csamt: sum("csamt") };
  return { id: 1, kind: "SALE", no: "INV/26-27/0001", date: utc(2026, 11, 5), partyId: 1, partyName: "Party", gstin: "", partyType: "UNREGISTERED", pos: SELLER, reverseCharge: false, itcEligible: true, total: t.txval + t.iamt + t.camt + t.samt + t.csamt, ...t, ...p };
}

describe("period codes and due dates", () => {
  it("codes months, quarters, halves and years and parses them back", () => {
    const d = utc(2026, 11, 20);
    expect(monthCode(d)).toBe("2026-11");
    expect(quarterCode(d)).toBe("FY2026-27-Q3");
    expect(quarterCode(utc(2027, 2, 1))).toBe("FY2026-27-Q4");
    expect(quarterCode(utc(2026, 4, 1))).toBe("FY2026-27-Q1");
    expect(coveringCodes(d)).toEqual(["2026-11", "FY2026-27-Q3", "FY2026-27-H2", "FY2026-27"]);
    expect(parsePeriodCode("FY2026-27-Q4")).toMatchObject({ cadence: "quarter" });
    expect(iso(parsePeriodCode("FY2026-27-Q4")!.to)).toBe("2027-03-31");
    expect(iso(parsePeriodCode("FY2026-27-H1")!.to)).toBe("2026-09-30");
    expect(parsePeriodCode("FY2026-28")).toBeNull();
    expect(parsePeriodCode("2026-13")).toBeNull();
  });

  it("offers only valid periods per return", () => {
    expect(periodChoices("IFF", "2026-27").map((c) => c.value)).toEqual(["2026-04", "2026-05", "2026-07", "2026-08", "2026-10", "2026-11", "2027-01", "2027-02"]);
    expect(periodChoices("GSTR9", "2026-27")).toEqual([{ value: "FY2026-27", label: "FY 2026-27" }]);
    expect(isValidPeriodFor("IFF", "2026-06")).toBe(false);
    expect(isValidPeriodFor("GSTR1", "FY2026-27-Q3")).toBe(true);
    expect(isValidPeriodFor("GSTR9", "2026-11")).toBe(false);
  });

  it("knows the due dates", () => {
    expect(iso(dueDateOf("GSTR1", "2026-11"))).toBe("2026-12-11");
    expect(iso(dueDateOf("GSTR1", "FY2026-27-Q3"))).toBe("2027-01-13");
    expect(iso(dueDateOf("GSTR3B", "2026-11"))).toBe("2026-12-20");
    expect(iso(dueDateOf("GSTR3B", "2027-03"))).toBe("2027-04-20");
    expect(iso(dueDateOf("CMP08", "FY2026-27-Q4"))).toBe("2027-04-18");
    expect(iso(dueDateOf("GSTR4", "FY2026-27"))).toBe("2027-04-30");
    expect(iso(dueDateOf("GSTR9", "FY2026-27"))).toBe("2027-12-31");
    expect(iso(dueDateOf("ITC04", "FY2026-27-H1"))).toBe("2026-10-25");
  });
});

describe("interest and late fee", () => {
  it("charges 18% a year for each day after the due date", () => {
    expect(daysLate(utc(2026, 12, 20), utc(2026, 12, 20))).toBe(0);
    expect(daysLate(utc(2026, 12, 20), utc(2026, 12, 30))).toBe(10);
    // 1,00,000 x 18% x 10 / 365 = 493.15
    expect(lateInterest(100000, utc(2026, 12, 20), utc(2026, 12, 30))).toBe(493);
    expect(lateInterest(100000, utc(2026, 12, 20), utc(2026, 12, 19))).toBe(0);
  });

  it("caps the late fee by return and turnover", () => {
    expect(lateFee("GSTR3B", 10)).toMatchObject({ total: 500, cgst: 250, sgst: 250 });
    expect(lateFee("GSTR3B", 100, { turnover: 1_00_00_000 }).total).toBe(2000);
    expect(lateFee("GSTR3B", 300, { turnover: 3_00_00_000 }).total).toBe(5000);
    expect(lateFee("GSTR3B", 300, { turnover: 9_00_00_000 }).total).toBe(10000);
    expect(lateFee("GSTR1", 100, { nil: true }).total).toBe(500);
    expect(lateFee("GSTR1", 5, { nil: true }).total).toBe(100);
    expect(lateFee("GSTR4", 100).total).toBe(2000);
    // GSTR-9: Rs 50 a day up to 5 crore, capped at 0.04% of turnover (Rs 400 on 10 lakh)
    expect(lateFee("GSTR9", 30, { turnover: 10_00_000 }).total).toBe(400);
    expect(lateFee("IFF", 30).total).toBe(0);
    expect(lateFee("GSTR3B", 0).total).toBe(0);
  });
});

/** A stand-in for the transaction: one filed GSTR-1 for November 2026. */
function fakeTx(filed: string[], out?: object, note?: object) {
  return {
    gstFiling: { findFirst: async (a: { where: { period: { in: string[] } } }) => (a.where.period.in.some((p) => filed.includes(p)) ? { id: 1 } : null) },
    outgoing: { findFirst: async () => out ?? null },
    returnDoc: { findFirst: async () => note ?? null },
  } as never;
}

describe("amendments", () => {
  const today = utc(2027, 1, 10);
  it("keeps the first number and date when the period's GSTR-1 is filed", async () => {
    const tx = fakeTx(["2026-11"], { date: utc(2026, 11, 5), invoiceNo: "INV/26-27/0007", challanNo: null, originalInvoiceNo: null, originalInvoiceDate: null });
    expect(await isPeriodFiled(tx, utc(2026, 11, 5))).toBe(true);
    expect(await markAmendment(tx, "outgoing", 7, today)).toEqual({ amendedAt: today, originalInvoiceNo: "INV/26-27/0007", originalInvoiceDate: utc(2026, 11, 5) });
  });

  it("leaves open periods alone and keeps the first original on a second amendment", async () => {
    expect(await markAmendment(fakeTx([], { date: utc(2026, 11, 5), invoiceNo: "A1", originalInvoiceNo: null, originalInvoiceDate: null }), "outgoing", 7, today)).toEqual({});
    const again = await markAmendment(fakeTx(["FY2026-27-Q3"], { date: utc(2026, 12, 1), invoiceNo: "A2", originalInvoiceNo: "A1", originalInvoiceDate: utc(2026, 11, 5) }), "outgoing", 7, today);
    expect(again).toMatchObject({ originalInvoiceNo: "A1", originalInvoiceDate: utc(2026, 11, 5) });
  });

  it("amends credit notes to clients only, and blocks deleting filed documents", async () => {
    const debit = fakeTx(["2026-11"], undefined, { date: utc(2026, 11, 5), noteNo: "DN/1", direction: "TO_SUPPLIER", originalNoteNo: null, originalNoteDate: null });
    expect(await markAmendment(debit, "returnDoc", 1, today)).toEqual({});
    const credit = fakeTx(["2026-11"], undefined, { date: utc(2026, 11, 5), noteNo: "CN/1", direction: "FROM_CLIENT", originalNoteNo: null, originalNoteDate: null });
    expect(await markAmendment(credit, "returnDoc", 1, today)).toMatchObject({ originalNoteNo: "CN/1" });
    await expect(assertNotFiled(fakeTx(["2026-11"], { date: utc(2026, 11, 5), originalInvoiceDate: null }), "outgoing", 1, "delete")).rejects.toThrow(/GSTR-1 is filed/);
    await expect(assertNotFiled(fakeTx([], { date: utc(2026, 11, 5), originalInvoiceDate: null }), "outgoing", 1, "cancel")).resolves.toBeUndefined();
  });

  it("splits amended documents into B2BA, B2CLA and CDNRA with the portal JSON", () => {
    const amend = (p: Partial<GstDoc> & { lines: GstLine[] }): AmendedDoc => ({ ...doc(p), origNo: "INV/26-27/0001", origDate: utc(2026, 10, 2) });
    const b2b = amend({ gstin: GSTIN, partyType: "REGULAR", pos: "27", lines: [line(1000, 18, true)] });
    const big = amend({ id: 2, pos: "27", lines: [line(150000, 18, true)] });
    const small = amend({ id: 3, lines: [line(100, 18, false)] });
    const cn = amend({ id: 4, kind: "CREDIT_NOTE", no: "CN/26-27/0002", gstin: GSTIN, partyType: "REGULAR", pos: "27", lines: [line(100, 18, true)] });
    const a = buildAmendments([b2b, big, small], [cn], SELLER);
    expect([a.b2ba.length, a.b2cla.length, a.cdnra.length, a.other.length]).toEqual([1, 1, 1, 1]);
    const j = amendmentsJson(a) as { b2ba: { ctin: string; inv: { oinum: string; oidt: string; inum: string }[] }[]; b2cla: { pos: string }[]; cdnra: { nt: { ont_num: string; nt_num: string }[] }[] };
    expect(j.b2ba[0]).toMatchObject({ ctin: GSTIN, inv: [{ oinum: "INV/26-27/0001", oidt: "02-10-2026", inum: "INV/26-27/0001" }] });
    expect(j.b2cla[0].pos).toBe("27");
    expect(j.cdnra[0].nt[0]).toMatchObject({ ont_num: "INV/26-27/0001", nt_num: "CN/26-27/0002" });
    expect(amendmentsJson({ b2ba: [], b2cla: [], cdnra: [], other: [] })).toEqual({});
  });
});

describe("IFF", () => {
  it("is for the first two months of a quarter and carries only B2B and registered notes", () => {
    expect([4, 5, 6, 7, 1, 2, 3].map(isIffMonth)).toEqual([true, true, false, true, true, true, false]);
    const g = buildGstr1([doc({ gstin: GSTIN, partyType: "REGULAR", pos: "27", lines: [line(1000, 18, true)] }), doc({ id: 2, lines: [line(100, 18, false)] })], [], SELLER);
    const j = iffJson(g, "24AAAAA0000A1Z5", "112026");
    expect(Object.keys(j)).toEqual(["gstin", "fp", "version", "hash", "b2b", "cdnr"]);
    expect(j.b2b).toHaveLength(1);
  });
});

describe("GSTR-2A", () => {
  it("reads B2B invoices and credit notes", () => {
    const r = parse2a({
      gstin: "24AAAAA0000A1Z5",
      fp: "112026",
      b2b: [{ ctin: GSTIN, inv: [{ inum: "S-1", idt: "03-11-2026", val: 1180, itms: [{ num: 1801, itm_det: { rt: 18, txval: 1000, iamt: 180, camt: 0, samt: 0, csamt: 0 } }] }] }],
      cdn: [{ ctin: GSTIN, nt: [{ ntty: "C", nt_num: "CN-9", nt_dt: "10-11-2026", val: 118, itms: [{ itm_det: { txval: 100, iamt: 18 } }] }] }],
    });
    expect(r.period).toBe("112026");
    expect(r.invoices).toHaveLength(2);
    expect(r.invoices[0]).toMatchObject({ ctin: GSTIN, inum: "S-1", txval: 1000, iamt: 180, val: 1180 });
    expect(iso(r.invoices[0].date)).toBe("2026-11-03");
    expect(r.invoices[1]).toMatchObject({ inum: "CN-9", txval: -100, iamt: -18 });
    expect(parse2a({ data: { b2b: [] } }).invoices).toEqual([]);
  });
});

describe("credit reversals", () => {
  it("rule 42 reverses the exempt share of common credit, rule 43 spreads capital goods over 60 months", () => {
    const r = rule42({ common: { ...ZERO, camt: 1000, samt: 1000 }, exemptTurnover: 25000, totalTurnover: 100000 });
    expect(r.share).toBe(0.25);
    expect(r.reversal).toMatchObject({ camt: 250, samt: 250 });
    expect(r.eligible).toMatchObject({ camt: 750, samt: 750 });
    expect(rule42({ common: { ...ZERO, iamt: 1000 }, exemptTurnover: 0, totalTurnover: 100, nonBusiness: true }).reversal.iamt).toBe(50);
    expect(rule42({ common: { ...ZERO, iamt: 1000 }, exemptTurnover: 5, totalTurnover: 0 }).reversal.iamt).toBe(0);
    expect(rule43(60000, 20, 100)).toEqual({ monthly: 1000, reversal: 200 });
  });

  it("settles payments against the oldest bills and reverses credit on what is unpaid after 180 days", () => {
    const bill = (id: number, date: Date, amount: number, extra: Partial<Bill> = {}): Bill => ({ id, partyId: 1, date, amount, tax: { ...ZERO, camt: (amount * 9) / 118, samt: (amount * 9) / 118 }, itcReversed: 0, itcReversedAt: null, no: `B${id}`, partyName: "S", ...extra });
    const today = utc(2027, 1, 1);
    const bills = [bill(1, utc(2026, 5, 1), 1180), bill(2, utc(2026, 6, 1), 1180), bill(3, utc(2026, 12, 1), 1180)];
    // 1,000 opening balance owed is settled first, then bill 1 in full and half of bill 2
    const s = billStatus(bills, new Map([[1, 1000 + 1180 + 590]]), new Map([[1, 1000]]), today);
    expect(s.map((b) => b.unpaid)).toEqual([0, 590, 1180]);
    expect(s[1].toReverse).toBe(90); // half of 180 tax
    expect(s[2].toReverse).toBe(0); // only 31 days old
    const paidLater = billStatus([bill(2, utc(2026, 6, 1), 1180, { itcReversed: 90 })], new Map([[1, 1180]]), new Map(), today);
    expect(paidLater[0]).toMatchObject({ unpaid: 0, toReverse: 0, reclaimable: true });
    expect(splitByHeads(90, { ...ZERO, camt: 90, samt: 90 })).toMatchObject({ camt: 45, samt: 45 });
  });

  it("puts reversals and reclaims into GSTR-3B table 4 and the tax payment", () => {
    const sale = doc({ lines: [line(10000, 18, false)] });
    const buy = doc({ kind: "PURCHASE", gstin: GSTIN, partyType: "REGULAR", lines: [line(5000, 18, false)] });
    const base = buildGstr3b({ sales: [sale], creditNotes: [], purchases: [buy], debitNotes: [], expenses: [] }, SELLER);
    const r = applyItcAdjustments(base, { rule42: { ...ZERO, camt: 50, samt: 50 }, rule37: { ...ZERO, camt: 100, samt: 100 }, reclaimed: { ...ZERO, camt: 20, samt: 20 } });
    expect(r.itcNet.camt).toBe(450 - 50 - 100 + 20);
    expect(r.setOff.cash.c).toBe(900 - 320);
    const j = patchGstr3bJson(gstr3bJson(r, "24AAAAA0000A1Z5", "112026"), r);
    expect(j.itc_elg.itc_rev.find((x) => x.ty === "OTH")).toMatchObject({ camt: 100 });
    expect(j.itc_elg.itc_rev.find((x) => x.ty === "RUL")).toMatchObject({ camt: 50 });
    expect(applyItcAdjustments(base, null).setOff).toEqual(base.setOff);
  });
});

describe("GSTR-9 and 9C", () => {
  it("adds up the year by table and agrees with the books", () => {
    const b2c = doc({ date: utc(2026, 5, 10), lines: [line(10000, 18, false), line(500, 0, false, { taxability: "EXEMPT", rate: 0 })] });
    const b2b = doc({ id: 2, date: utc(2026, 8, 10), gstin: GSTIN, partyType: "REGULAR", pos: "27", lines: [line(20000, 12, true)] });
    const exp = doc({ id: 3, date: utc(2026, 9, 1), partyType: "OVERSEAS", pos: "96", lut: true, lines: [line(5000, 18, true, { iamt: 0 })] });
    const cn = doc({ id: 4, kind: "CREDIT_NOTE", date: utc(2026, 6, 1), lines: [line(1000, 18, false)] });
    const buy = doc({ id: 5, kind: "PURCHASE", date: utc(2026, 5, 2), gstin: GSTIN, partyType: "REGULAR", lines: [line(8000, 18, false)] });
    const data = { sales: [b2c, b2b, exp], creditNotes: [cn], purchases: [buy], debitNotes: [], expenses: [] };
    const g = buildGstr9(data, SELLER, 2026, { interest: 12, lateFee: 100 });
    expect(g.t4.a.txval).toBe(10000);
    expect(g.t4.b).toMatchObject({ txval: 20000, iamt: 2400 });
    expect(g.t4.i.txval).toBe(1000);
    expect(g.t4.n.txval).toBe(29000);
    expect(g.t5).toMatchObject({ a: 5000, d: 500, n: 5500, o: 34500 });
    expect(g.t6.b.camt).toBe(720);
    expect(g.t7.j.camt).toBe(720);
    // output tax 1800 + 2400 - 180 = 4020, credit 1440 used first
    expect(g.t9.payable.i + g.t9.payable.c + g.t9.payable.s).toBe(4020);
    expect(g.t9.itc.c + g.t9.itc.s + g.t9.itc.i).toBe(1440);
    expect(g.hsnOut.length).toBeGreaterThan(0);
    expect(g.hsnIn[0]).toMatchObject({ hsn: "8539", txval: 8000 });
    expect(gstr9Lines(g).map((p) => p.lines[0].key)).toEqual(["4A", "5A", "6A", "7A", "8B"]);
    expect(fyMonths(2026)).toHaveLength(12);
    const c = buildGstr9c(data, g);
    expect(c.every((r) => r.diff === 0)).toBe(true);
  });
});

describe("UIN holders", () => {
  it("are billed like registered buyers", () => {
    expect(isValidUin("0717UNO00157UNO")).toBe(true);
    expect(isValidUin("27AAPFU0939F1ZV")).toBe(false);
    expect(isRegistered({ gstin: "0717UNO00157UNO", partyType: "UIN" })).toBe(true);
    const g = buildGstr1([doc({ gstin: "0717UNO00157UNO", partyType: "UIN", pos: "07", lines: [line(1000, 18, true)] })], [], SELLER);
    expect(g.b2b).toHaveLength(1);
  });
});
