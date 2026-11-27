import { describe, expect, it } from "vitest";
import { amountInWords, lineAmount, money, money2, moneyCompact, sumAmounts } from "@/lib/money";

describe("lineAmount", () => {
  it("is exact (no float drift)", () => {
    expect(lineAmount("10", "42.10")).toBe("421.00");
    expect(lineAmount("0.1", "3")).toBe("0.30");
    expect(lineAmount("1.005", "100")).toBe("100.50");
    expect(lineAmount("12.345", "10")).toBe("123.45");
  });
});

describe("sumAmounts", () => {
  it("adds in paise", () => {
    expect(sumAmounts(["0.10", "0.20"])).toBe("0.30");
    expect(sumAmounts([])).toBe("0.00");
  });
});

describe("formatting", () => {
  it("formats Indian rupees", () => {
    expect(money(2738388)).toBe("₹27,38,388");
    expect(money2(28815.2)).toBe("₹28,815.20");
    expect(moneyCompact(450000)).toBe("₹4.5L");
    expect(moneyCompact(80000)).toBe("₹80K");
  });
});

describe("amountInWords", () => {
  it("uses the Indian system", () => {
    expect(amountInWords(125050)).toBe("Rupees One Lakh Twenty Five Thousand Fifty Only");
    expect(amountInWords(10000000)).toBe("Rupees One Crore Only");
    expect(amountInWords(7400000)).toContain("Seventy Four Lakh");
    expect(amountInWords(54856.88)).toBe("Rupees Fifty Four Thousand Eight Hundred Fifty Six and Eighty Eight Paise Only");
    expect(amountInWords(0)).toBe("Rupees Zero Only");
    expect(amountInWords(19)).toBe("Rupees Nineteen Only");
  });
});
