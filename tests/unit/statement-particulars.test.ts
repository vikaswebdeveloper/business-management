import { describe, expect, it } from "vitest";
import { shortParticulars, type DocGoods } from "@/lib/statement-particulars";

const goods = new Map<string, DocGoods>([
  [
    "b1",
    [
      { hsn: "8539", itemHsn: "8539", itemName: "LED Bulb 9W" },
      { hsn: null, itemHsn: "7408", itemName: "Copper Wire 1.5mm" },
      { hsn: "8539", itemHsn: "8539", itemName: "LED Bulb 12W" },
    ],
  ],
  ["b2", [{ hsn: null, itemHsn: null, itemName: "Ceiling Fan" }]],
  ["r3", [{ hsn: "3917", itemHsn: "3917", itemName: "PVC Pipe" }]],
]);

describe("short statement particulars", () => {
  it("a bill shows its number and the HSN codes once each", () => {
    expect(shortParticulars({ key: "b1", kind: "BILL", ref: "CH-10001", details: "LED Bulb 9W 69 Pcs @ 75, Copper Wire 1.5mm 5 Roll @ 1490" }, goods)).toBe("CH-10001 · HSN 8539, 7408");
  });
  it("an item without an HSN code is shown by name", () => {
    expect(shortParticulars({ key: "b2", kind: "BILL", ref: "CH-10013", details: "Ceiling Fan 3 Pcs @ 1990 + freight 200" }, goods)).toBe("CH-10013 · Ceiling Fan · freight 200");
  });
  it("a return is marked as returned goods", () => {
    expect(shortParticulars({ key: "r3", kind: "RETURN", ref: "", details: "Goods returned: PVC Pipe 2 Pcs @ 140" }, goods)).toBe("Goods returned · HSN 3917");
  });
  it("a payment shows the mode and the reference once, without the term", () => {
    expect(shortParticulars({ key: "p1", kind: "PAYMENT", ref: "UTR6364919344", details: "Online / UPI · Partial / credit · UTR6364919344" }, goods)).toBe("Online / UPI · UTR6364919344");
    expect(shortParticulars({ key: "p2", kind: "PAYMENT", ref: "619731", details: "Cheque · Daily · cheque 619731 (Bank of Baroda)" }, goods)).toBe("cheque 619731 (Bank of Baroda)");
    expect(shortParticulars({ key: "p3", kind: "PAYMENT", ref: "", details: "Cash · Daily" }, goods)).toBe("Cash");
  });
});
