import { describe, expect, it } from "vitest";
import { costWithoutTax, netRoundOff, stockFigures, valueStock, type StockEvent, type StockItem } from "@/lib/report-math";
import { todayDate } from "@/lib/dates";

const d = (s: string) => new Date(`${s}T00:00:00.000Z`);
const item = (over: Partial<StockItem> = {}): StockItem => ({ itemId: 1, openingQty: 0, openingValue: 0, fallback: 0, ...over });
const all = { from: d("2000-01-01"), to: d("2100-01-01") };

describe("moving average cost", () => {
  it("weights purchases by quantity and charges only what was sold", () => {
    // 100 at 40 and 50 at 52: (4000 + 2600) / 150 = 44; sell 30 at 44
    const v = valueStock([item()], [
      { kind: "PURCHASE", itemId: 1, date: d("2026-04-01"), qty: 100, value: 4000 },
      { kind: "PURCHASE", itemId: 1, date: d("2026-04-02"), qty: 50, value: 2600 },
      { kind: "SALE", itemId: 1, date: d("2026-04-03"), qty: 30 },
    ]);
    const f = stockFigures(v, all);
    expect(f.cogs).toBe(1320);
    expect(f.closingStock).toBe(6600 - 1320);
  });

  it("a closed month does not change when later purchases are added", () => {
    const base: StockEvent[] = [
      { kind: "PURCHASE", itemId: 1, date: d("2026-04-01"), qty: 10, value: 100 },
      { kind: "SALE", itemId: 1, date: d("2026-04-20"), qty: 5 },
    ];
    const april = { from: d("2026-04-01"), to: d("2026-04-30") };
    const before = stockFigures(valueStock([item()], base), april).cogs;
    const later = stockFigures(valueStock([item()], [...base, { kind: "PURCHASE", itemId: 1, date: d("2026-05-02"), qty: 10, value: 500 }]), april).cogs;
    expect(before).toBe(50);
    expect(later).toBe(50);
  });

  it("months add up to the whole period", () => {
    const v = valueStock([item()], [
      { kind: "PURCHASE", itemId: 1, date: d("2026-04-01"), qty: 10, value: 100 },
      { kind: "SALE", itemId: 1, date: d("2026-04-20"), qty: 5 },
      { kind: "PURCHASE", itemId: 1, date: d("2026-05-02"), qty: 10, value: 300 },
      { kind: "SALE", itemId: 1, date: d("2026-05-20"), qty: 8 },
    ]);
    const apr = stockFigures(v, { from: d("2026-04-01"), to: d("2026-04-30") }).cogs;
    const may = stockFigures(v, { from: d("2026-05-01"), to: d("2026-05-31") }).cogs;
    expect(apr + may).toBe(stockFigures(v, { from: d("2026-04-01"), to: d("2026-05-31") }).cogs);
  });

  it("returns to suppliers take their value out of stock", () => {
    const v = valueStock([item()], [
      { kind: "PURCHASE", itemId: 1, date: d("2026-04-01"), qty: 10, value: 100 },
      { kind: "PURCHASE_RETURN", itemId: 1, date: d("2026-04-02"), qty: 2, value: 30 },
      { kind: "SALE", itemId: 1, date: d("2026-04-03"), qty: 8 },
    ]);
    const f = stockFigures(v, all);
    expect(f.purchases).toBe(70);
    expect(f.cogs).toBe(70);
    expect(f.closingStock).toBe(0);
  });

  it("client returns go back at cost, damage is a loss and extra stock a gain", () => {
    const v = valueStock([item({ itemId: 1 }), item({ itemId: 2, fallback: 35 })], [
      { kind: "PURCHASE", itemId: 1, date: d("2026-04-01"), qty: 100, value: 4400 },
      { kind: "SALE", itemId: 1, date: d("2026-04-02"), qty: 30 },
      { kind: "CLIENT_RETURN", itemId: 1, date: d("2026-04-03"), qty: 5 },
      { kind: "ADJUST", itemId: 1, date: d("2026-04-04"), qty: -4 },
      { kind: "ADJUST", itemId: 2, date: d("2026-04-04"), qty: 2 },
    ]);
    const f = stockFigures(v, all);
    expect(f.cogs).toBe(25 * 44);
    expect(f.stockLoss).toBe(4 * 44 - 2 * 35);
  });

  it("stock value always balances", () => {
    const v = valueStock([item({ openingQty: 10, openingValue: 90 })], [
      { kind: "PURCHASE", itemId: 1, date: d("2026-04-01"), qty: 7, value: 77.77 },
      { kind: "SALE", itemId: 1, date: d("2026-04-02"), qty: 20 }, // more than is on hand
      { kind: "PURCHASE", itemId: 1, date: d("2026-04-05"), qty: 9, value: 101 },
      { kind: "ADJUST", itemId: 1, date: d("2026-04-06"), qty: -1 },
    ]);
    const f = stockFigures(v, { from: d("2026-04-02"), to: d("2026-04-30") });
    expect(Math.abs(Math.round((f.openingStock + f.purchases - f.cogs - f.stockLoss - f.closingStock) * 100))).toBe(0);
  });

  it("rounds to paise", () => {
    const v = valueStock([item()], [
      { kind: "PURCHASE", itemId: 1, date: d("2026-04-01"), qty: 3, value: 10 },
      { kind: "SALE", itemId: 1, date: d("2026-04-02"), qty: 1 },
    ]);
    expect(stockFigures(v, all).cogs).toBe(3.33);
  });
});

describe("opening stock", () => {
  it("is valued at cost and is never profit", () => {
    const v = valueStock([item({ openingQty: 10, openingValue: 400 })], [{ kind: "SALE", itemId: 1, date: d("2026-04-10"), qty: 4 }]);
    const f = stockFigures(v, { from: d("2026-04-01"), to: d("2026-04-30") });
    expect(f.openingStock).toBe(400);
    expect(f.purchases).toBe(0);
    expect(f.stockLoss).toBe(0);
    expect(f.cogs).toBe(160);
    expect(f.closingStock).toBe(240);
  });

  it("without a value it is valued at the purchase price", () => {
    const v = valueStock([item({ openingQty: 5, fallback: 20 })], []);
    expect(stockFigures(v, all).openingStock).toBe(100);
  });

  it("services have no stock and no cost of goods sold", () => {
    const v = valueStock([item({ isService: true, fallback: 100 })], [{ kind: "SALE", itemId: 1, date: d("2026-04-10"), qty: 4 }]);
    expect(stockFigures(v, all)).toEqual({ openingStock: 0, purchases: 0, cogs: 0, stockLoss: 0, closingStock: 0 });
  });
});

describe("purchase price without GST", () => {
  it("strips GST and cess when the price includes tax", () => {
    expect(costWithoutTax({ purchaseRate: 118, gstRate: 18, cessRate: 0, rateIncludesTax: true })).toBeCloseTo(100, 9);
  });
  it("leaves a price without tax, or an exempt item, alone", () => {
    expect(costWithoutTax({ purchaseRate: 118, gstRate: 18, cessRate: 0, rateIncludesTax: false })).toBe(118);
    expect(costWithoutTax({ purchaseRate: 50, gstRate: 18, cessRate: 0, rateIncludesTax: true, taxability: "EXEMPT" })).toBe(50);
  });
});

describe("round-off", () => {
  it("is income on sales and supplier notes, an expense on purchases and client notes", () => {
    expect(netRoundOff({ sales: 0.4, purchases: 0.3, clientNotes: -0.2, supplierNotes: 0.1 })).toBe(0.4);
  });
});

describe("today in India", () => {
  it("is already the next day at 1 am in India while UTC is still on the previous day", () => {
    // 19:30 UTC on 31 Dec is 01:00 on 1 Jan in India
    expect(todayDate(new Date("2026-12-31T19:30:00Z")).toISOString().slice(0, 10)).toBe("2027-01-01");
  });
  it("is the same day during Indian business hours", () => {
    expect(todayDate(new Date("2026-12-24T05:00:00Z")).toISOString().slice(0, 10)).toBe("2026-12-24");
  });
});
