import { describe, expect, it } from "vitest";
import { buildItc04, itc04Periods, outstanding, receiptError, type JwChallan, type JwReceipt } from "@/lib/job-work";

const d = (s: string) => new Date(`${s}T00:00:00.000Z`);
const challan: JwChallan = {
  id: 1,
  date: d("2025-05-10"),
  challanNo: "JW/25-26/0001",
  partyName: "Dyeing Works",
  partyGstin: "24AAAPL1234C1Z5",
  partyState: "24",
  lines: [
    { itemId: 10, itemName: "Grey Fabric", hsn: "5208", uqc: "MTR", quantity: 100, rate: 42, amount: 4200, gstRate: 5 },
    { itemId: 11, itemName: "Thread", hsn: "5204", uqc: "KGS", quantity: 5, rate: 300, amount: 1500, gstRate: 12 },
  ],
};
const back: JwReceipt[] = [{ id: 7, date: d("2025-11-02"), refNo: "DW-88", challanId: 1, lines: [{ itemId: 10, quantity: 60 }] }];

describe("ITC-04", () => {
  it("puts goods sent in table 4 and goods received in table 5A of their own period", () => {
    const [h1, h2] = itc04Periods("2025-26");
    const a = buildItc04([challan], back, h1.from, h1.to);
    expect(a.sent).toHaveLength(2);
    expect(a.received).toHaveLength(0);
    expect(a.totals.sentValue).toBe(5700);
    const b = buildItc04([challan], back, h2.from, h2.to);
    expect(b.sent).toHaveLength(0);
    expect(b.received).toEqual([expect.objectContaining({ challanNo: "JW/25-26/0001", refNo: "DW-88", qty: 60, uqc: "MTR" })]);
  });

  it("has half-years and the whole year", () => {
    const p = itc04Periods("2025-26");
    expect(p.map((x) => x.key)).toEqual(["H1", "H2", "Y"]);
    expect(p[0].to.toISOString().slice(0, 10)).toBe("2025-09-30");
    expect(p[1].to.toISOString().slice(0, 10)).toBe("2026-03-31");
    expect(itc04Periods("bad")).toEqual([]);
  });
});

describe("goods with job workers", () => {
  it("lists what is still away with its value, and flags inputs away for over a year", () => {
    const now = outstanding([challan], back, d("2025-12-01"));
    expect(now.map((o) => [o.itemName, o.pending, o.value, o.overdue])).toEqual([
      ["Grey Fabric", 40, 1680, false],
      ["Thread", 5, 1500, false],
    ]);
    const late = outstanding([challan], back, d("2026-06-01"));
    expect(late.every((o) => o.overdue)).toBe(true);
    // before the receipt, everything is still away
    expect(outstanding([challan], back, d("2025-06-01"))[0].pending).toBe(100);
  });

  it("refuses more back than is pending, or an item not on the challan", () => {
    expect(receiptError(challan, back, [{ itemId: 10, quantity: 40 }])).toBeNull();
    expect(receiptError(challan, back, [{ itemId: 10, quantity: 41 }])).toMatch(/Only 40/);
    expect(receiptError(challan, back, [{ itemId: 99, quantity: 1 }])).toMatch(/not on the challan/);
    expect(receiptError(challan, back, [])).toMatch(/at least one/);
    // editing the earlier receipt does not count it against itself
    expect(receiptError(challan, back, [{ itemId: 10, quantity: 100 }], 7)).toBeNull();
  });
});
