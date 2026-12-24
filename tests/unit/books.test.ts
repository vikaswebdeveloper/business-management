import { describe, expect, it } from "vitest";
import { balanceSheet, depreciation, fyLabel, fyStartOf, journalPnl, trialBalance, type TbLine } from "@/lib/books-math";

const d = (s: string) => new Date(`${s}T00:00:00.000Z`);

describe("financial year", () => {
  it("starts on 1 April", () => {
    expect(fyStartOf(d("2027-03-31")).toISOString().slice(0, 10)).toBe("2026-04-01");
    expect(fyStartOf(d("2026-04-01")).toISOString().slice(0, 10)).toBe("2026-04-01");
    expect(fyLabel(d("2026-12-24"))).toBe("2026-27");
  });
});

describe("depreciation (written-down value, by days)", () => {
  const asset = { rate: 15, opening: 100000, openingDate: d("2026-04-01"), moves: [] };

  it("charges the full rate over a whole year", () => {
    expect(depreciation(asset, d("2026-04-01"), d("2027-03-31"))).toBe(15000);
  });

  it("charges the next year on the written-down value", () => {
    expect(depreciation(asset, d("2027-04-01"), d("2028-03-31"))).toBe(12750);
  });

  it("charges part of a year by days", () => {
    // 183 days of 365
    expect(depreciation(asset, d("2026-04-01"), d("2026-09-30"))).toBe(7520.55);
  });

  it("charges an addition from the day it was bought", () => {
    const withAddition = { ...asset, moves: [{ date: d("2026-10-01"), amount: 36500 }] };
    // 15000 on the opening value, plus 36500 x 15% x 182 / 365
    expect(depreciation(withAddition, d("2026-04-01"), d("2027-03-31"))).toBe(17730);
    // next year on 136500 - 17730
    expect(depreciation(withAddition, d("2027-04-01"), d("2028-03-31"))).toBe(17815.5);
  });

  it("parts of a period add up to the whole", () => {
    const a = depreciation(asset, d("2026-04-01"), d("2026-12-31"));
    const b = depreciation(asset, d("2027-01-01"), d("2027-03-31"));
    expect(Math.round((a + b) * 100) / 100).toBeCloseTo(15000, 1);
  });

  it("is zero without a rate or before the asset existed", () => {
    expect(depreciation({ ...asset, rate: 0 }, d("2026-04-01"), d("2027-03-31"))).toBe(0);
    expect(depreciation(asset, d("2025-04-01"), d("2026-03-31"))).toBe(0);
  });
});

const line = (key: string, nature: TbLine["nature"], amount: number, section: TbLine["section"] = "Current assets"): TbLine => ({
  key,
  name: key,
  section,
  nature,
  amount,
});

describe("trial balance and balance sheet", () => {
  it("agree in the first year", () => {
    const now = [
      line("capital", "capital", -100000, "Capital account"),
      line("bank", "asset", 60000, "Cash and bank"),
      line("purchases", "expense", 40000, "Purchase accounts"),
      line("sales", "income", -50000, "Sales accounts"),
      line("debtors", "asset", 50000, "Sundry debtors"),
    ];
    const tb = trialBalance(now, [], { booksOpening: 0, yearOpening: 0 });
    expect(tb.debit).toBe(150000);
    expect(tb.credit).toBe(150000);
    expect(tb.difference).toBe(0);
    const bs = balanceSheet(tb, 10000);
    expect(bs.profitForYear).toBe(20000);
    expect(bs.totalLiabilities).toBe(120000);
    expect(bs.totalAssets).toBe(120000);
    expect(bs.difference).toBe(0);
  });

  it("carries earlier years' profit and stock into a later year", () => {
    const before = [
      line("capital", "capital", -100000, "Capital account"),
      line("bank", "asset", 110000, "Cash and bank"),
      line("purchases", "expense", 20000, "Purchase accounts"),
      line("sales", "income", -30000, "Sales accounts"),
    ];
    const now = [
      line("capital", "capital", -100000, "Capital account"),
      line("bank", "asset", 120000, "Cash and bank"),
      line("purchases", "expense", 20000, "Purchase accounts"),
      line("sales", "income", -40000, "Sales accounts"),
    ];
    const tb = trialBalance(now, before, { booksOpening: 0, yearOpening: 5000 });
    // this year's sales only; no purchases this year
    expect(tb.lines.find((l) => l.key === "sales")?.amount).toBe(-10000);
    expect(tb.lines.find((l) => l.key === "purchases")).toBeUndefined();
    expect(tb.lines.find((l) => l.key === "stock:opening")?.amount).toBe(5000);
    // earlier years: 30000 sales - 20000 purchases + 5000 stock left = 15000 profit (credit)
    expect(tb.lines.find((l) => l.key === "pl:bf")?.amount).toBe(-15000);
    expect(tb.difference).toBe(0);
    const bs = balanceSheet(tb, 2000);
    expect(bs.profitForYear).toBe(7000);
    expect(bs.totalAssets).toBe(122000);
    expect(bs.difference).toBe(0);
  });

  it("sets GST off into one payable line and shows a difference when the books do not agree", () => {
    const now = [
      line("capital", "capital", -1000, "Capital account"),
      line("bank", "asset", 1180, "Cash and bank"),
      line("sales", "income", -1000, "Sales accounts"),
      line("gst:output", "tax", -180, "Duties and taxes"),
      line("gst:input", "tax", 0.5, "Duties and taxes"),
      line("purchases", "expense", 999.5, "Purchase accounts"),
    ];
    const tb = trialBalance(now, [], { booksOpening: 0, yearOpening: 0 });
    expect(tb.difference).toBe(0);
    const bs = balanceSheet(tb, 0);
    expect(bs.liabilities.find((r) => r.key === "tax:net")?.amount).toBe(179.5);
    expect(bs.difference).toBe(0);

    const broken = trialBalance([...now, line("stray", "asset", 10)], [], { booksOpening: 0, yearOpening: 0 });
    expect(broken.difference).toBe(10);
    expect(balanceSheet(broken, 0).difference).toBe(-10);
  });
});

describe("journals in the profit and loss", () => {
  it("adds other income and takes off other expenses and depreciation", () => {
    const p = journalPnl(
      [
        { debitGroup: "BANK", creditGroup: "INDIRECT_INCOME", amount: 1000 },
        { debitGroup: "INDIRECT_EXPENSE", creditGroup: "BANK", amount: 200 },
        { debitGroup: "BANK", creditGroup: "CAPITAL", amount: 50000 },
      ],
      300,
    );
    expect(p).toEqual({ directIncome: 0, indirectIncome: 1000, directExpense: 0, indirectExpense: 200, depreciation: 300, net: 500 });
  });
});
