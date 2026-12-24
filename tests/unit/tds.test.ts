import { describe, expect, it } from "vitest";
import { billOwed, isTdsSection, settledBy, suggest194Q, taxAtRate, validRate } from "@/lib/tds";

describe("TDS and TCS", () => {
  it("settles a payment for the cash plus the TDS", () => {
    expect(settledBy(9800, 200)).toBe(10000);
  });
  it("adds TCS to a sale and takes TDS off a purchase", () => {
    expect(billOwed("sale", { amount: 118000, tcs: 118 })).toBe(118118);
    expect(billOwed("purchase", { amount: 100000, freight: 500, tds: 100 })).toBe(100400);
  });
  it("194Q taxes only the part above Rs 50 lakh in the year", () => {
    expect(suggest194Q(0, 10_00_000)).toBe(0);
    expect(suggest194Q(45_00_000, 10_00_000)).toBe(500); // 5 lakh above the limit at 0.1%
    expect(suggest194Q(60_00_000, 2_00_000)).toBe(200); // already above: the whole bill
    expect(suggest194Q(60_00_000, 0)).toBe(0);
  });
  it("rates and sections", () => {
    expect(taxAtRate(100000, 0.1)).toBe(100);
    expect(taxAtRate(100000, 0)).toBe(0);
    expect(validRate(1)).toBe(true);
    expect(validRate(25)).toBe(false);
    expect(validRate(-1)).toBe(false);
    expect(isTdsSection("194C")).toBe(true);
    expect(isTdsSection("194Z")).toBe(false);
    expect(isTdsSection(null)).toBe(false);
  });
});
