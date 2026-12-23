import { describe, expect, it } from "vitest";
import { parseItemGst, parsePartyGst } from "@/lib/gst-input";
import { isValidGstin } from "@/lib/gst";
import { sampleGstin } from "@/lib/sample-data";
import { expenseCost } from "@/lib/report-math";

const fd = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.append(k, v);
  return f;
};

describe("item GST fields", () => {
  it("reads HSN, rate, cess and taxability", () => {
    expect(parseItemGst(fd({ hsn: " 8539 ", gstRate: "12", cessRate: "", taxability: "TAXABLE", rateIncludesTax: "on" }))).toEqual({
      hsn: "8539",
      gstRate: "12",
      cessRate: "0",
      taxability: "TAXABLE",
      rateIncludesTax: true,
    });
  });
  it("refuses a wrong HSN or rate", () => {
    expect(() => parseItemGst(fd({ hsn: "853", gstRate: "18" }))).toThrow(/HSN/);
    expect(() => parseItemGst(fd({ hsn: "8539", gstRate: "17" }))).toThrow(/GST rate/);
  });
});

describe("party GST fields", () => {
  it("takes the state from a valid GSTIN and marks the party registered", () => {
    expect(parsePartyGst(fd({ gstType: "UNREGISTERED", gstin: "27aapfu0939f1zv", stateCode: "24" }))).toEqual({
      gstType: "REGULAR",
      gstin: "27AAPFU0939F1ZV",
      stateCode: "27",
      pincode: null,
    });
  });
  it("refuses an invalid GSTIN, and a registered party without one", () => {
    expect(() => parsePartyGst(fd({ gstType: "REGULAR", gstin: "27AAPFU0939F1ZA" }))).toThrow(/not valid/);
    expect(() => parsePartyGst(fd({ gstType: "REGULAR", gstin: "" }))).toThrow(/GSTIN/);
  });
  it("keeps an unregistered party's chosen state", () => {
    expect(parsePartyGst(fd({ gstType: "CONSUMER", stateCode: "24", pincode: "395002" }))).toEqual({ gstType: "CONSUMER", gstin: null, stateCode: "24", pincode: "395002" });
  });
});

describe("sample data", () => {
  it("makes valid GSTINs", () => {
    expect(isValidGstin(sampleGstin("24", "AAKFS4821L"))).toBe(true);
    expect(isValidGstin(sampleGstin("27", "AAMAH6757M"))).toBe(true);
  });
});

describe("expense cost", () => {
  it("with input tax credit only the taxable value is a cost", () => {
    expect(expenseCost({ itcEligible: true, amount: 1180, taxable: 1000 })).toBe(1000);
    expect(expenseCost({ itcEligible: false, amount: 1180, taxable: 1000 })).toBe(1180);
  });
});
