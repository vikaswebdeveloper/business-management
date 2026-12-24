import { describe, expect, it } from "vitest";
import { buildGstr1, type GstDoc, type GstLine } from "@/lib/gst-math";
import { stockFigures, valueStock, type StockEvent } from "@/lib/report-math";
import { dayBook, rateTotals, rateWise, register, registerTotals, stockSummary, stockSummaryTotals, type RegisterLine, type Voucher } from "@/lib/reports";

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

let nextId = 1;
function doc(p: Partial<GstDoc> & { lines: GstLine[] }): GstDoc {
  const sum = (k: "txval" | "iamt" | "camt" | "samt" | "csamt") => p.lines.reduce((s, l) => s + l[k], 0);
  const t = { txval: sum("txval"), iamt: sum("iamt"), camt: sum("camt"), samt: sum("samt"), csamt: sum("csamt") };
  const id = nextId++;
  return {
    id,
    kind: "SALE",
    no: `INV/26-27/${String(id).padStart(4, "0")}`,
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

describe("GST rate-wise summary", () => {
  const sales = [
    doc({ lines: [line(1000, 5, false), line(2000, 18, false)] }),
    doc({ pos: "27", gstin: "27AAPFU0939F1ZV", partyType: "REGULAR", lines: [line(5000, 18, true), line(300, 0, true, { taxability: "EXEMPT" })] }),
    doc({ pos: "29", lines: [line(150000, 12, true)] }),
  ];
  const notes = [doc({ kind: "CREDIT_NOTE", no: "CN/26-27/0001", lines: [line(400, 18, false)] })];

  it("sales less credit notes add up to the net totals of GSTR-1", () => {
    const rows = rateWise([...sales.map((d) => ({ doc: d, sign: 1 as const })), ...notes.map((d) => ({ doc: d, sign: -1 as const }))]);
    const t = rateTotals(rows);
    const g = buildGstr1(sales, notes, SELLER);
    expect(t.txval).toBeCloseTo(g.totals.net.txval, 2);
    expect(t.iamt).toBeCloseTo(g.totals.net.iamt, 2);
    expect(t.camt).toBeCloseTo(g.totals.net.camt, 2);
    expect(t.samt).toBeCloseTo(g.totals.net.samt, 2);
    expect(t.csamt).toBeCloseTo(g.totals.net.csamt, 2);
  });

  it("groups by rate, with exempt supplies on a row of their own", () => {
    const rows = rateWise(sales.map((d) => ({ doc: d, sign: 1 as const })));
    expect(rows.map((r) => r.label)).toEqual(["GST 5%", "GST 12%", "GST 18%", "Exempt"]);
    const r18 = rows.find((r) => r.rate === 18)!;
    expect(r18.txval).toBe(7000);
    expect(r18.iamt).toBe(900);
    expect(r18.camt + r18.samt).toBe(360);
    expect(r18.total).toBe(8260);
    expect(rows.find((r) => r.key === "EXEMPT")!.tax).toBe(0);
  });
});

describe("registers", () => {
  const l = (p: Partial<RegisterLine>): RegisterLine => ({ partyId: 1, partyName: "Patel", itemId: 1, itemName: "Fabric", unit: "Mtr", qty: 10, taxable: 100, tax: 5, sign: 1, ...p });
  const lines = [l({}), l({ itemId: 2, itemName: "Yarn", qty: 2, taxable: 300, tax: 54 }), l({ partyId: 2, partyName: "Shah", qty: 5, taxable: 50, tax: 2.5 }), l({ qty: 1, taxable: 10, tax: 0.5, sign: -1 })];

  it("item-wise takes notes off and sums quantity, taxable value and tax", () => {
    const rows = register(lines, "item");
    const fabric = rows.find((r) => r.name === "Fabric")!;
    expect(fabric).toMatchObject({ qty: 14, taxable: 140, tax: 7, total: 147, unit: "Mtr" });
    expect(rows[0].name).toBe("Yarn"); // biggest first
  });

  it("party-wise and item-wise totals are the same", () => {
    expect(registerTotals(register(lines, "party"))).toEqual(registerTotals(register(lines, "item")));
    expect(registerTotals(register(lines, "party"))).toEqual({ taxable: 440, tax: 61, total: 501 });
  });
});

describe("stock summary", () => {
  const items = [
    { itemId: 1, name: "Fabric", unit: "Mtr", openingQty: 10, openingValue: 400, fallback: 40 },
    { itemId: 2, name: "Yarn", unit: "Kg", openingQty: 0, openingValue: 0, fallback: 100 },
    { itemId: 3, name: "Freight", unit: "Trip", openingQty: 0, openingValue: 0, fallback: 0, isService: true },
  ];
  const events: StockEvent[] = [
    { kind: "PURCHASE", itemId: 1, date: utc(2026, 10, 20), qty: 10, value: 500, seq: 1 },
    { kind: "SALE", itemId: 1, date: utc(2026, 11, 2), qty: 5, seq: 2 },
    { kind: "PURCHASE", itemId: 2, date: utc(2026, 11, 3), qty: 4, value: 480, seq: 3 },
    { kind: "CLIENT_RETURN", itemId: 1, date: utc(2026, 11, 4), qty: 1, seq: 4 },
    { kind: "ADJUST", itemId: 2, date: utc(2026, 11, 6), qty: -1, seq: 5 },
    { kind: "PURCHASE_RETURN", itemId: 2, date: utc(2026, 11, 7), qty: 1, value: 120, seq: 6 },
    { kind: "SALE", itemId: 1, date: utc(2026, 12, 2), qty: 3, seq: 7 },
  ];
  const v = valueStock(items, events);
  const nov = { from: utc(2026, 11, 1), to: utc(2026, 11, 30) };

  it("opening, inward, outward and closing per item, services left out", () => {
    const rows = stockSummary(items, v, nov);
    expect(rows.map((r) => r.name)).toEqual(["Fabric", "Yarn"]);
    const fabric = rows[0];
    // 10 opening + 10 bought in October = 20 at 45 each by 1 November
    expect(fabric).toMatchObject({ openingQty: 20, openingValue: 900, inQty: 1, outQty: 5, closingQty: 16 });
    expect(fabric.closingValue).toBe(720);
    const yarn = rows[1];
    expect(yarn).toMatchObject({ openingQty: 0, inQty: 4, inValue: 480, outQty: 2, closingQty: 2 });
  });

  it("the closing value adds up to the closing stock of the P&L", () => {
    const t = stockSummaryTotals(stockSummary(items, v, nov));
    const f = stockFigures(v, nov);
    expect(t.openingValue).toBeCloseTo(f.openingStock, 2);
    expect(t.closingValue).toBeCloseTo(f.closingStock, 2);
  });
});

describe("day book", () => {
  const v = (p: Partial<Voucher>): Voucher => ({ key: "k", date: utc(2026, 11, 5), type: "Sale", no: "", party: "P", details: "", amount: 100, sort: 0, ...p });

  it("orders by date, then by entry, and totals each voucher type", () => {
    const book = dayBook([v({ key: "b", date: utc(2026, 11, 6), type: "Receipt", amount: 50 }), v({ key: "a", sort: 2 }), v({ key: "c", sort: 1, amount: 25.5 })]);
    expect(book.rows.map((r) => r.key)).toEqual(["c", "a", "b"]);
    expect(book.byType).toEqual([
      { type: "Sale", count: 2, amount: 125.5 },
      { type: "Receipt", count: 1, amount: 50 },
    ]);
  });
});
