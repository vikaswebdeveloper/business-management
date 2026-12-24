import { describe, expect, it } from "vitest";
import { canConvert, canSetStatus, conversionFields, isEditable, nextOrderNo, orderBase, orderPrefix, type ConvertSource } from "@/lib/orders";

const d = (s: string) => new Date(`${s}T00:00:00.000Z`);

describe("order numbers", () => {
  it("numbers per kind and financial year", () => {
    expect(orderBase(orderPrefix("QUOTE"), d("2026-12-24"))).toBe("QT/26-27/");
    expect(orderBase(orderPrefix("PO"), d("2027-03-31"))).toBe("PO/26-27/");
    expect(orderBase(orderPrefix("PO"), d("2027-04-01"))).toBe("PO/27-28/");
  });

  it("continues after the highest number in the same series only", () => {
    const base = "QT/26-27/";
    expect(nextOrderNo([], base)).toBe("QT/26-27/0001");
    expect(nextOrderNo(["QT/26-27/0001", "QT/26-27/0007", "QT/25-26/0042", "QTB2/26-27/0099"], base)).toBe("QT/26-27/0008");
  });

  it("gives each branch GSTIN its own series, at most 6 letters", () => {
    expect(orderPrefix("QUOTE", "B2")).toBe("QTB2");
    expect(orderPrefix("PO", "surat-01")).toBe("POSURA");
    expect(orderBase(orderPrefix("QUOTE", "B2"), d("2026-06-01"))).toBe("QTB2/26-27/");
  });
});

describe("order status", () => {
  it("only open or accepted orders can be edited or converted", () => {
    for (const s of ["OPEN", "ACCEPTED"]) {
      expect(isEditable(s)).toBe(true);
      expect(canConvert(s)).toBe(true);
    }
    for (const s of ["REJECTED", "CONVERTED", "CANCELLED"]) {
      expect(isEditable(s)).toBe(false);
      expect(canConvert(s)).toBe(false);
    }
  });

  it("allows the hand-made status changes and never touches converted orders", () => {
    expect(canSetStatus("OPEN", "ACCEPTED")).toBe(true);
    expect(canSetStatus("OPEN", "REJECTED")).toBe(true);
    expect(canSetStatus("ACCEPTED", "CANCELLED")).toBe(true);
    expect(canSetStatus("REJECTED", "OPEN")).toBe(true);
    expect(canSetStatus("CANCELLED", "OPEN")).toBe(true);
    expect(canSetStatus("REJECTED", "ACCEPTED")).toBe(false);
    expect(canSetStatus("CONVERTED", "OPEN")).toBe(false);
    expect(canSetStatus("CONVERTED", "CANCELLED")).toBe(false);
    expect(canSetStatus("OPEN", "CONVERTED")).toBe(false);
  });
});

const base: ConvertSource = {
  kind: "QUOTE",
  orderNo: "QT/26-27/0003",
  partyId: 7,
  partyGstType: "REGULAR",
  placeOfSupply: "24",
  branchId: null,
  note: "Rate valid for 15 days",
  taxable: 1000,
  cgst: 25,
  sgst: 25,
  igst: 0,
  cess: 0,
  roundOff: 0,
  amount: 1050,
  lines: [
    { itemId: 3, quantity: "10", rate: "100", discountPct: "0", gstRate: "5" },
    { itemId: 4, quantity: "2.5", rate: "40", discountPct: "10", gstRate: "5" },
  ],
};

const get = (f: [string, string][], k: string) => f.filter(([key]) => key === k).map(([, v]) => v);

describe("converting an order", () => {
  it("maps a quotation to the sale form", () => {
    const f = conversionFields(base, "2026-12-24");
    expect(get(f, "date")).toEqual(["2026-12-24"]);
    expect(get(f, "partyId")).toEqual(["7"]);
    expect(get(f, "branchId")).toEqual(["main"]);
    expect(get(f, "placeOfSupply")).toEqual(["24"]);
    expect(get(f, "line_itemId")).toEqual(["3", "4"]);
    expect(get(f, "line_quantity")).toEqual(["10", "2.5"]);
    expect(get(f, "line_rate")).toEqual(["100", "40"]);
    expect(get(f, "line_discount")).toEqual(["", "10"]);
    expect(get(f, "challanNo")).toEqual(["QT/26-27/0003"]);
    expect(get(f, "status")).toEqual(["DELIVERED"]);
    expect(get(f, "note")).toEqual(["From quotation QT/26-27/0003. Rate valid for 15 days"]);
    expect(get(f, "lut")).toEqual([]);
    expect(get(f, "reverseCharge")).toEqual([]);
  });

  it("maps a purchase order to the purchase form", () => {
    const f = conversionFields({ ...base, kind: "PO", orderNo: "PO/26-27/0001", note: null, branchId: 2 }, "2026-12-24");
    expect(get(f, "branchId")).toEqual(["2"]);
    expect(get(f, "note")).toEqual(["From purchase order PO/26-27/0001"]);
    expect(get(f, "challanNo")).toEqual([]);
    expect(get(f, "billNo")).toEqual([""]);
  });

  it("reads back LUT on an export quote and reverse charge from the figures", () => {
    const lut = conversionFields({ ...base, partyGstType: "OVERSEAS", cgst: 0, sgst: 0, amount: 1000 }, "2026-12-24");
    expect(get(lut, "lut")).toEqual(["on"]);
    expect(get(lut, "reverseCharge")).toEqual([]);
    const rcm = conversionFields({ ...base, amount: 1000 }, "2026-12-24");
    expect(get(rcm, "reverseCharge")).toEqual(["on"]);
    // an import is billed at the taxable value too, but it is not reverse charge
    const imp = conversionFields({ ...base, kind: "PO", partyGstType: "OVERSEAS", cgst: 0, sgst: 0, igst: 50, amount: 1000 }, "2026-12-24");
    expect(get(imp, "reverseCharge")).toEqual([]);
  });
});
