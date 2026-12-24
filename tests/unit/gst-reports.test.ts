import { describe, expect, it } from "vitest";
import {
  buildGstr1,
  buildGstr3b,
  cmp08,
  dueDates,
  gstr1Json,
  gstr3bJson,
  makePeriod,
  normInvoice,
  parse2b,
  periodFromSearch,
  quarterOfMonth,
  reconcile,
  setOff,
  ZERO,
  type GstDoc,
  type GstLine,
} from "@/lib/gst-math";

const utc = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d));
const SELLER = "24";

function line(txval: number, rate: number, inter: boolean, extra: Partial<GstLine> = {}): GstLine {
  const tax = Math.round(txval * rate) / 100;
  return {
    hsn: "8539",
    desc: "LED Bulb",
    uqc: "PCS",
    unit: "Pcs",
    qty: 10,
    rate,
    cessRate: 0,
    taxability: "TAXABLE",
    isService: false,
    txval,
    iamt: inter ? tax : 0,
    camt: inter ? 0 : tax / 2,
    samt: inter ? 0 : tax / 2,
    csamt: 0,
    ...extra,
  };
}

function doc(p: Partial<GstDoc> & { lines: GstLine[] }): GstDoc {
  const sum = (k: "txval" | "iamt" | "camt" | "samt" | "csamt") => p.lines.reduce((s, l) => s + l[k], 0);
  const t = { txval: sum("txval"), iamt: sum("iamt"), camt: sum("camt"), samt: sum("samt"), csamt: sum("csamt") };
  return {
    id: 1,
    kind: "SALE",
    no: "INV/26-27/0001",
    date: utc(2026, 11, 5),
    partyId: 1,
    partyName: "Party",
    gstin: "",
    partyType: "UNREGISTERED",
    pos: SELLER,
    reverseCharge: false,
    itcEligible: true,
    total: t.txval + t.iamt + t.camt + t.samt + t.csamt,
    ...t,
    ...p,
  };
}

describe("periods", () => {
  it("defaults to the previous month and builds quarters", () => {
    const p = periodFromSearch({}, utc(2026, 12, 23));
    expect(p).toMatchObject({ kind: "month", fy: "2026-27", fp: "112026", key: "11" });
    const q = makePeriod("2026-27", "Q4")!;
    expect(q.from.toISOString().slice(0, 10)).toBe("2027-01-01");
    expect(q.to.toISOString().slice(0, 10)).toBe("2027-03-31");
    expect(q.fp).toBe("032027");
    expect(quarterOfMonth(4)).toBe(1);
    expect(quarterOfMonth(12)).toBe(3);
    expect(quarterOfMonth(2)).toBe(4);
  });
  it("due dates", () => {
    const p = makePeriod("2026-27", "11")!;
    expect(dueDates(p, false).map((d) => d.date.toISOString().slice(0, 10))).toEqual(["2026-12-11", "2026-12-20"]);
    expect(dueDates(makePeriod("2026-27", "Q3")!, true)[0].date.toISOString().slice(0, 10)).toBe("2027-01-18");
  });
});

describe("GSTR-1", () => {
  const b2b = doc({ id: 1, no: "INV/26-27/0001", gstin: "27AAPFU0939F1ZV", partyType: "REGULAR", pos: "27", lines: [line(1000, 18, true), line(500, 5, true)] });
  const b2cl = doc({ id: 2, no: "INV/26-27/0002", pos: "27", lines: [line(150000, 18, true)] });
  const b2cs = doc({ id: 3, no: "INV/26-27/0003", lines: [line(2000, 18, false), line(300, 0, false, { taxability: "EXEMPT" })] });
  const exp = doc({ id: 4, no: "INV/26-27/0004", partyType: "OVERSEAS", pos: "96", lines: [line(5000, 0, true)] });
  const cn = doc({ id: 9, kind: "CREDIT_NOTE", no: "CN-9", lines: [line(500, 18, false)] });

  const g = buildGstr1([b2b, b2cl, b2cs, exp], [cn], SELLER);

  it("puts every sale in the right table", () => {
    expect(g.b2b.map((d) => d.id)).toEqual([1]);
    expect(g.b2cl.map((d) => d.id)).toEqual([2]);
    expect(g.exp.map((d) => d.id)).toEqual([4]);
    // the small credit note reduces B2C small
    expect(g.b2cs).toEqual([{ splyTy: "INTRA", pos: "24", rt: 18, txval: 1500, iamt: 0, camt: 135, samt: 135, csamt: 0 }]);
    expect(g.nil.find((n) => n.splyTy === "INTRAB2C")?.exempt).toBe(300);
    expect(g.docs[0]).toMatchObject({ from: "INV/26-27/0001", to: "INV/26-27/0004", total: 4 });
  });

  it("splits the HSN summary into B2B and B2C", () => {
    expect(g.hsnB2b.map((h) => [h.rt, h.txval])).toEqual([
      [5, 500],
      [18, 1000],
    ]);
    expect(g.hsnB2c.reduce((s, h) => s + h.txval, 0)).toBe(150000 + 2000 + 300 + 5000 - 500);
  });

  it("writes the portal JSON", () => {
    const j = gstr1Json(g, "24AAPFU0939F1ZX", "112026");
    expect(Object.keys(j)).toEqual(expect.arrayContaining(["gstin", "fp", "b2b", "b2cl", "b2cs", "cdnr", "cdnur", "exp", "nil", "hsn", "doc_issue"]));
    expect(j.b2b[0].ctin).toBe("27AAPFU0939F1ZV");
    expect(j.b2b[0].inv[0]).toMatchObject({ inum: "INV/26-27/0001", idt: "05-11-2026", pos: "27", rchrg: "N", inv_typ: "R" });
    expect(j.b2b[0].inv[0].itms.map((i) => i.num)).toEqual([501, 1801]);
    expect(j.exp[0].exp_typ).toBe("WOPAY");
  });
});

describe("GSTR-3B and set-off", () => {
  it("uses IGST credit first, then CGST and SGST credit only against their own head or IGST", () => {
    const r = setOff({ i: 100, c: 50, s: 50, cs: 0 }, { i: 120, c: 10, s: 80, cs: 0 });
    // IGST credit: 100 to IGST, 20 to CGST; CGST credit 10 to CGST; SGST credit 50 to SGST
    expect(r.cash).toEqual({ i: 0, c: 20, s: 0, cs: 0 });
    expect(r.balance).toEqual({ i: 0, c: 0, s: 30, cs: 0 });
  });

  it("builds the tables from sales, purchases and notes", () => {
    const sale = doc({ lines: [line(10000, 18, false)] });
    const sez = doc({ id: 2, partyType: "SEZ", gstin: "27AAPFU0939F1ZV", pos: "27", lines: [line(1000, 18, true)] });
    const unregInter = doc({ id: 3, pos: "27", lines: [line(2000, 12, true)] });
    const purchase = doc({ id: 4, kind: "PURCHASE", gstin: "24AAPFU0939F1ZX", partyType: "REGULAR", lines: [line(5000, 18, false)] });
    const rcm = doc({ id: 5, kind: "PURCHASE", reverseCharge: true, lines: [line(1000, 5, false)] });
    const blocked = doc({ id: 6, kind: "PURCHASE", itcEligible: false, lines: [line(1000, 28, false)] });
    const r = buildGstr3b({ sales: [sale, sez, unregInter], creditNotes: [], purchases: [purchase, rcm, blocked], debitNotes: [], expenses: [] }, SELLER);
    expect(r.a).toMatchObject({ txval: 12000, camt: 900, samt: 900, iamt: 240 });
    expect(r.b).toMatchObject({ txval: 1000, iamt: 180 });
    expect(r.d).toMatchObject({ txval: 1000, camt: 25, samt: 25 });
    expect(r.interUnreg).toEqual([{ pos: "27", txval: 2000, iamt: 240 }]);
    expect(r.itcReverse).toMatchObject({ camt: 25, samt: 25 });
    expect(r.itcReversed).toMatchObject({ camt: 140, samt: 140 });
    expect(r.itcNet).toMatchObject({ camt: 450 + 25, samt: 450 + 25 });
    const j = gstr3bJson(r, "24AAPFU0939F1ZX", "112026");
    expect(Object.keys(j)).toEqual(["gstin", "ret_period", "sup_details", "inter_sup", "itc_elg", "inward_sup"]);
  });
});

describe("composition", () => {
  it("CMP-08 at 1%", () => {
    const c = cmp08([doc({ lines: [line(100000, 0, false)] })], [], [], 1);
    expect(c).toMatchObject({ turnover: 100000, cgst: 500, sgst: 500, totalPayable: 1000 });
  });
});

describe("GSTR-2B matching", () => {
  it("reads the portal file and matches invoices", () => {
    const file = {
      data: {
        gstin: "24AAPFU0939F1ZX",
        rtnprd: "112026",
        docdata: {
          b2b: [
            {
              ctin: "27AAPFU0939F1ZV",
              trdnm: "Supplier One",
              inv: [
                { inum: "A/001", dt: "03-11-2026", val: 1180, items: [{ txval: 1000, igst: 180, cgst: 0, sgst: 0, cess: 0 }] },
                { inum: "A/002", dt: "04-11-2026", val: 2360, items: [{ txval: 2000, igst: 360, cgst: 0, sgst: 0, cess: 0 }] },
                { inum: "A/003", dt: "05-11-2026", val: 118, items: [{ txval: 100, igst: 18, cgst: 0, sgst: 0, cess: 0 }] },
              ],
            },
          ],
        },
      },
    };
    const twoB = parse2b(file);
    expect(twoB.invoices).toHaveLength(3);
    const books = [
      { id: 1, ctin: "27AAPFU0939F1ZV", supplier: "Supplier One", inum: "a-001", date: utc(2026, 11, 3), val: 1180, txval: 1000, iamt: 180, camt: 0, samt: 0, csamt: 0 },
      { id: 2, ctin: "27AAPFU0939F1ZV", supplier: "Supplier One", inum: "A/002", date: utc(2026, 11, 4), val: 2000, txval: 1800, iamt: 324, camt: 0, samt: 0, csamt: 0 },
      { id: 3, ctin: "27AAPFU0939F1ZV", supplier: "Supplier One", inum: "A/009", date: utc(2026, 11, 9), val: 500, txval: 500, iamt: 0, camt: 0, samt: 0, csamt: 0 },
    ];
    const rows = reconcile(books, twoB.invoices);
    const by = (s: string) => rows.filter((r) => r.status === s).map((r) => r.inum);
    expect(by("MATCHED")).toEqual(["A/001"]);
    expect(by("MISMATCH")).toEqual(["A/002"]);
    expect(by("ONLY_2B")).toEqual(["A/003"]);
    expect(by("ONLY_BOOKS")).toEqual(["A/009"]);
    expect(normInvoice("inv/0012")).toBe("INV0012");
    expect(ZERO.txval).toBe(0);
  });
});

describe("documents issued (table 13) with cancelled invoices", () => {
  it("counts cancelled invoices in the range and takes them off the net", async () => {
    const { docRange } = await import("@/lib/gst-math");
    expect(docRange("Invoices for outward supply", ["INV/26-27/0001", "INV/26-27/0003"], ["INV/26-27/0002"])).toEqual({
      type: "Invoices for outward supply",
      from: "INV/26-27/0001",
      to: "INV/26-27/0003",
      total: 3,
      cancelled: 1,
      net: 2,
    });
  });
});

describe("exports and SEZ under LUT", () => {
  const lutLine = (txval: number) => line(txval, 18, true, { iamt: 0 });
  const expLut = doc({ id: 11, no: "INV/26-27/0011", partyType: "OVERSEAS", pos: "96", lut: true, lines: [lutLine(10000)] });
  const expPaid = doc({ id: 12, no: "INV/26-27/0012", partyType: "OVERSEAS", pos: "96", lines: [line(5000, 18, true)] });
  const sezLut = doc({ id: 13, no: "INV/26-27/0013", partyType: "SEZ", gstin: "27AAPFU0939F1ZV", pos: "27", lut: true, lines: [lutLine(2000)] });

  it("splits exports into with and without payment, and marks SEZ invoices", async () => {
    const { withoutPayment } = await import("@/lib/gst-math");
    expect(withoutPayment(expLut)).toBe(true);
    expect(withoutPayment(expPaid)).toBe(false);
    const g = buildGstr1([expLut, expPaid, sezLut], [], SELLER);
    const json = gstr1Json(g, "24AAPFU0939F1ZX", "112026");
    expect(json.exp.map((e) => [e.exp_typ, e.inv.map((i) => i.inum)])).toEqual([
      ["WPAY", ["INV/26-27/0012"]],
      ["WOPAY", ["INV/26-27/0011"]],
    ]);
    expect(json.b2b[0].inv[0].inv_typ).toBe("SEWOP");
    // zero rated lines are never reported as nil rated
    expect(g.nil).toEqual([]);
  });

  it("puts LUT supplies in GSTR-3B 3.1 (b) with no tax", () => {
    const r = buildGstr3b({ sales: [expLut, sezLut], creditNotes: [], purchases: [], debitNotes: [], expenses: [] }, SELLER);
    expect(r.b.txval).toBe(12000);
    expect(r.b.iamt).toBe(0);
    expect(r.a).toEqual(ZERO);
  });

  it("a credit note on an export under LUT is EXPWOP", () => {
    const note = doc({ id: 14, kind: "CREDIT_NOTE", no: "CN/26-27/0001", partyType: "OVERSEAS", pos: "96", lut: true, lines: [lutLine(1000)] });
    const g = buildGstr1([], [note], SELLER);
    expect(g.cdnur[0].typ).toBe("EXPWOP");
  });
});

describe("UTGST, HSN, e-way bills and imports", () => {
  it("names the state tax UTGST in union territories without a legislature", async () => {
    const { sgstLabel, isUtgstState } = await import("@/lib/gst-math");
    expect(sgstLabel("04")).toBe("UTGST"); // Chandigarh
    expect(sgstLabel("38")).toBe("UTGST"); // Ladakh
    expect(sgstLabel("07")).toBe("SGST"); // Delhi has a legislature
    expect(sgstLabel("01")).toBe("SGST"); // Jammu and Kashmir
    expect(isUtgstState(null)).toBe(false);
  });

  it("reports services with UQC NA and no quantity, with the HSN description", () => {
    const svc = line(1000, 18, false, { hsn: "996511", uqc: "OTH", isService: true, qty: 3, hsnDesc: "Road transport of goods" });
    const g = buildGstr1([doc({ lines: [svc, line(500, 18, false)] })], [], SELLER);
    const row = g.hsnB2c.find((h) => h.hsn === "996511")!;
    expect(row).toMatchObject({ uqc: "NA", qty: 0, desc: "Road transport of goods", txval: 1000 });
    expect(g.hsnB2c.find((h) => h.hsn === "8539")).toMatchObject({ uqc: "PCS", qty: 10, desc: "LED Bulb" });
  });

  it("asks for 6 digit HSN codes above Rs 5 crore turnover", async () => {
    const { hsnDigitsRequired } = await import("@/lib/gst-math");
    expect(hsnDigitsRequired(4_99_00_000)).toBe(4);
    expect(hsnDigitsRequired(5_00_00_001)).toBe(6);
  });

  it("flags goods over Rs 50,000 without an e-way bill, never services", async () => {
    const { needsEwayBill } = await import("@/lib/gst-math");
    expect(needsEwayBill({ total: 50001, lines: [{ isService: false }] })).toBe(true);
    expect(needsEwayBill({ total: 50000, lines: [{ isService: false }] })).toBe(false);
    expect(needsEwayBill({ total: 90000, ewayBillNo: "331000123456", lines: [{ isService: false }] })).toBe(false);
    expect(needsEwayBill({ total: 90000, lines: [{ isService: true }] })).toBe(false);
  });

  it("claims import of goods in 4 (A)(1) and import of services under reverse charge in 4 (A)(2)", () => {
    const goods = doc({ id: 21, kind: "PURCHASE", partyType: "OVERSEAS", pos: SELLER, boeNo: "1234567", lines: [line(10000, 18, true)] });
    const services = doc({ id: 22, kind: "PURCHASE", partyType: "OVERSEAS", pos: SELLER, lines: [line(2000, 18, true, { isService: true, hsn: "998313" })] });
    const r = buildGstr3b({ sales: [], creditNotes: [], purchases: [goods, services], debitNotes: [], expenses: [] }, SELLER);
    expect(r.itcImport.iamt).toBe(1800);
    expect(r.itcImportServices.iamt).toBe(360);
    expect(r.d.iamt).toBe(360);
    const json = gstr3bJson(r, "24AAPFU0939F1ZX", "112026");
    expect(json.itc_elg.itc_avl.find((x) => x.ty === "IMPS")!.iamt).toBe(360);
    expect(json.itc_elg.itc_net.iamt).toBe(2160);
  });

  it("puts the discount in the e-invoice line", async () => {
    const { einvoiceJson } = await import("@/lib/gst-math");
    const d = doc({ gstin: "27AAPFU0939F1ZV", partyType: "REGULAR", pos: "27", lines: [line(900, 18, true, { discountPct: 10, qty: 10 })] });
    const seller = { gstin: "24AAPFU0939F1ZX", legalName: "Seller", tradeName: "Seller", address: "Ring Road", city: "Surat", pincode: "395003", state: "24", phone: "", email: "" };
    const item = einvoiceJson(d, seller, { address: "MG Road", city: "Pune", pincode: "411001" }).ItemList[0];
    expect(item).toMatchObject({ TotAmt: 1000, Discount: 100, AssAmt: 900, UnitPrice: 100 });
  });

  it("has the GST reason codes for notes", async () => {
    const { NOTE_REASONS, noteReasonLabel } = await import("@/lib/gst-math");
    expect(NOTE_REASONS.map((r) => r.value)).toEqual(["01", "02", "03", "04", "05", "06", "07"]);
    expect(noteReasonLabel("02")).toBe("02 Post sale discount");
    expect(noteReasonLabel("99")).toBeNull();
  });
});
