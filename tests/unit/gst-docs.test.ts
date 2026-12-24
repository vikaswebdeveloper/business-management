import { describe, expect, it } from "vitest";
import { docBase, expenseTax, nextSeq } from "@/lib/gst-server";
import { docContext, gtaDefaultReverseCharge, gtaModeOf, lineTaxInput, lutAllowed, partyStateCode } from "@/lib/gst-doc";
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

describe("imports, LUT and GTA", () => {
  const biz = { scheme: "REGULAR" as const, state: "24" };
  const overseas = { gstType: "OVERSEAS", stateCode: "96" };
  it("an import is taxed as IGST, paid at customs: the supplier is owed the taxable value", () => {
    const ctx = docContext({ side: "purchase", business: biz, party: overseas, placeOfSupply: null });
    expect(ctx.reverseCharge).toBe(true);
    const b = taxBill([{ quantity: 1, rate: 1000, gstRate: 18 }], ctx);
    expect(b).toMatchObject({ igst: 180, cgst: 0, interState: true, payable: 1000 });
  });
  it("LUT only applies to exports and SEZ supplies", () => {
    expect(lutAllowed(overseas)).toBe(true);
    expect(lutAllowed({ gstType: "SEZ" })).toBe(true);
    expect(lutAllowed({ gstType: "REGULAR" })).toBe(false);
  });
  it("GTA freight: 5% under reverse charge or 12% forward charge, goods keep their own rate", () => {
    const freight = { gstRate: 18, cessRate: 1, isService: true };
    const goods = { gstRate: 18, isService: false };
    expect(lineTaxInput({ quantity: 1, rate: 1000 }, freight, "RCM").gstRate).toBe(5);
    expect(lineTaxInput({ quantity: 1, rate: 1000 }, freight, "RCM").cessRate).toBe(0);
    expect(lineTaxInput({ quantity: 1, rate: 1000 }, freight, "FCM12").gstRate).toBe(12);
    expect(lineTaxInput({ quantity: 1, rate: 1000 }, freight, "OFF").gstRate).toBe(18);
    expect(lineTaxInput({ quantity: 1, rate: 1000 }, freight, null).gstRate).toBe(18);
    expect(lineTaxInput({ quantity: 1, rate: 1000 }, goods, "RCM").gstRate).toBe(18);
    expect(gtaModeOf(undefined)).toBe("RCM");
    expect(gtaModeOf("FCM12")).toBe("FCM12");
  });
  it("GTA reverse charge starts ticked for registered clients only", () => {
    expect(gtaDefaultReverseCharge("RCM", { gstType: "REGULAR" })).toBe(true);
    expect(gtaDefaultReverseCharge("RCM", { gstType: "CONSUMER" })).toBe(false);
    expect(gtaDefaultReverseCharge("FCM12", { gstType: "REGULAR" })).toBe(false);
  });
  it("a GTA sale under reverse charge bills the taxable value", () => {
    const ctx = docContext({ side: "sale", business: biz, party: { gstType: "REGULAR", stateCode: "24" }, placeOfSupply: null, reverseCharge: true });
    const b = taxBill([lineTaxInput({ quantity: 1, rate: 10000 }, { gstRate: 18, isService: true }, "RCM")], ctx);
    expect(b).toMatchObject({ cgst: 250, sgst: 250, payable: 10000 });
  });
  it("the line discount is part of the tax input, kept between 0 and 100", () => {
    expect(lineTaxInput({ quantity: 2, rate: 50, discountPct: "12.5" }, { gstRate: 5 }).discountPct).toBe(12.5);
    expect(lineTaxInput({ quantity: 2, rate: 50, discountPct: 150 }, { gstRate: 5 }).discountPct).toBe(100);
  });
});
