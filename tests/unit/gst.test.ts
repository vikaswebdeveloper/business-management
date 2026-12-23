import { describe, expect, it } from "vitest";
import { amountInWords, financialYear, formatInvoiceNo, isValidGstin, taxBill } from "@/lib/gst";

describe("GSTIN", () => {
  it("accepts a valid GSTIN and rejects a wrong check digit", () => {
    expect(isValidGstin("27AAPFU0939F1ZV")).toBe(true);
    expect(isValidGstin("27aapfu0939f1zv")).toBe(true);
    expect(isValidGstin("27AAPFU0939F1ZA")).toBe(false);
    expect(isValidGstin("99AAPFU0939F1ZV")).toBe(false);
  });
});

describe("tax on a bill", () => {
  const line = { quantity: 10, rate: 100, gstRate: 18 };
  it("splits CGST and SGST inside the state", () => {
    const b = taxBill([line], { scheme: "REGULAR", sellerState: "24", placeOfSupply: "24" });
    expect(b).toMatchObject({ taxable: 1000, cgst: 90, sgst: 90, igst: 0, total: 1180, interState: false });
  });
  it("charges IGST to another state", () => {
    const b = taxBill([line], { scheme: "REGULAR", sellerState: "24", placeOfSupply: "27" });
    expect(b).toMatchObject({ taxable: 1000, igst: 180, cgst: 0, total: 1180, interState: true });
  });
  it("takes the tax out of a rate that includes it", () => {
    const b = taxBill([{ quantity: 1, rate: 118, gstRate: 18, rateIncludesTax: true }], { scheme: "REGULAR", sellerState: "24", placeOfSupply: "24" });
    expect(b.taxable).toBe(100);
    expect(b.total).toBe(118);
  });
  it("rounds the total to whole rupees", () => {
    const b = taxBill([{ quantity: 3, rate: 33.33, gstRate: 5 }], { scheme: "REGULAR", sellerState: "24", placeOfSupply: "24" });
    expect(b.total).toBe(105);
    expect(b.roundOff).toBe(round(105 - (99.99 + 2.5 + 2.5)));
  });
  it("a composition dealer charges no GST", () => {
    const b = taxBill([line], { scheme: "COMPOSITION", sellerState: "24", placeOfSupply: "24" });
    expect(b).toMatchObject({ taxable: 1000, cgst: 0, sgst: 0, igst: 0, total: 1000, chargesTax: false });
  });
  it("exempt items carry no tax", () => {
    const b = taxBill([{ ...line, taxability: "EXEMPT" }], { scheme: "REGULAR", sellerState: "24", placeOfSupply: "24" });
    expect(b.total).toBe(1000);
  });
});

const round = (n: number) => Math.round(n * 100) / 100;

describe("numbers and dates", () => {
  it("financial year and invoice number", () => {
    expect(financialYear(new Date(2026, 11, 23))).toBe("2026-27");
    expect(financialYear(new Date(2027, 2, 31))).toBe("2026-27");
    expect(financialYear(new Date(2027, 3, 1))).toBe("2027-28");
    expect(formatInvoiceNo("INV", "2026-27", 7)).toBe("INV/26-27/0007");
  });
  it("amount in words", () => {
    expect(amountInWords(1180)).toBe("Rupees One Thousand One Hundred Eighty Only");
    expect(amountInWords(1234567.5)).toBe("Rupees Twelve Lakh Thirty Four Thousand Five Hundred Sixty Seven and Fifty Paise Only");
  });
});

describe("CGST and SGST", () => {
  it("are always equal, each at half the rate", () => {
    const b = taxBill([{ quantity: 1, rate: 99.99, gstRate: 5 }], { scheme: "REGULAR", sellerState: "24", placeOfSupply: "24" });
    expect(b.cgst).toBe(b.sgst);
    expect(b.cgst).toBe(2.5);
  });
});
