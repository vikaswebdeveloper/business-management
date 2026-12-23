import { describe, expect, it } from "vitest";
import { docBase, expenseTax, nextSeq } from "@/lib/gst-server";
import { docContext, partyStateCode } from "@/lib/gst-doc";
import { taxBill } from "@/lib/gst";

describe("document numbers", () => {
  it("numbers per prefix and financial year", () => {
    expect(docBase("INV", new Date(2026, 11, 23))).toBe("INV/26-27/");
    expect(docBase("CN", new Date(2027, 4, 1))).toBe("CN/27-28/");
    expect(nextSeq([], "INV/26-27/")).toBe(1);
    expect(nextSeq(["INV/26-27/0001", "INV/26-27/0009", "INV/25-26/0040", null], "INV/26-27/")).toBe(10);
  });
});

describe("which tax applies", () => {
  const biz = { scheme: "REGULAR" as const, state: "24" };
  const line = [{ quantity: 1, rate: 1000, gstRate: 18 }];
  it("a sale inside the state is CGST and SGST, to another state IGST", () => {
    const inState = docContext({ side: "sale", business: biz, party: { gstType: "REGULAR", stateCode: "24" }, placeOfSupply: null });
    expect(taxBill(line, inState).cgst).toBe(90);
    const out = docContext({ side: "sale", business: biz, party: { gstType: "REGULAR", stateCode: "27" }, placeOfSupply: null });
    expect(out.placeOfSupply).toBe("27");
    expect(taxBill(line, out).igst).toBe(180);
  });
  it("a sale to an SEZ unit in the same state is still IGST", () => {
    const ctx = docContext({ side: "sale", business: biz, party: { gstType: "SEZ", stateCode: "24" }, placeOfSupply: null });
    expect(taxBill(line, ctx).igst).toBe(180);
  });
  it("an unregistered supplier charges no GST, unless reverse charge applies", () => {
    const party = { gstType: "UNREGISTERED", state: "Gujarat" };
    expect(taxBill(line, docContext({ side: "purchase", business: biz, party, placeOfSupply: null })).total).toBe(1000);
    expect(taxBill(line, docContext({ side: "purchase", business: biz, party, placeOfSupply: null, reverseCharge: true })).cgst).toBe(90);
  });
  it("a composition business charges no GST on sales", () => {
    const ctx = docContext({ side: "sale", business: { scheme: "COMPOSITION", state: "24" }, party: { gstType: "CONSUMER" }, placeOfSupply: null });
    expect(taxBill(line, ctx).total).toBe(1000);
  });
  it("party state from GSTIN, code or name", () => {
    expect(partyStateCode({ gstin: "27AAPFU0939F1ZV" })).toBe("27");
    expect(partyStateCode({ stateCode: "29" })).toBe("29");
    expect(partyStateCode({ state: "Gujarat" })).toBe("24");
  });
  it("tax inside an expense bill", () => {
    expect(expenseTax(1180, 18, false)).toEqual({ taxable: "1000.00", cgst: "90.00", sgst: "90.00", igst: "0.00" });
    expect(expenseTax(1180, 18, true).igst).toBe("180.00");
  });
});
