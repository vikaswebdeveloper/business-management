import { describe, expect, it } from "vitest";
import { advanceJson, advanceNet, advanceTables, advanceTax, type AdvanceRec } from "@/lib/advances";
import { buildGstr1, buildGstr3b, gstr1Json } from "@/lib/gst-math";

const day = (s: string) => new Date(`${s}T00:00:00.000Z`);
const NOV = { from: day("2026-11-01"), to: day("2026-11-30") };

function adv(date: string, amount: number, inter: boolean, adjusted: string | null, rate = 18): AdvanceRec {
  const t = advanceTax(amount, rate, inter);
  return { date: day(date), pos: inter ? "27" : "24", rate, interState: inter, ...t, adjustedDate: adjusted ? day(adjusted) : null };
}

describe("advance tax", () => {
  it("works the tax back out of an advance that includes it", () => {
    expect(advanceTax(11800, 18, false)).toEqual({ taxable: 10000, cgst: 900, sgst: 900, igst: 0, cess: 0 });
    expect(advanceTax(11800, 18, true)).toEqual({ taxable: 10000, cgst: 0, sgst: 0, igst: 1800, cess: 0 });
  });
  it("is zero without a rate or an amount", () => {
    expect(advanceTax(5000, 0, false)).toEqual({ taxable: 5000, cgst: 0, sgst: 0, igst: 0, cess: 0 });
    expect(advanceTax(0, 18, false).cgst).toBe(0);
  });
});

describe("GSTR-1 tables 11A and 11B", () => {
  const list = [
    adv("2026-11-05", 11800, false, null), // received, not invoiced: 11A
    adv("2026-11-10", 11800, false, "2026-11-20"), // received and invoiced in the same month: neither table
    adv("2026-10-15", 23600, true, "2026-11-12"), // received in October, invoiced in November: 11B
    adv("2026-10-20", 11800, false, "2026-12-02"), // October advance invoiced in December: not in November
    adv("2026-11-25", 11800, true, "2026-12-03"), // received now, invoiced next month: 11A
  ];
  const t = advanceTables(list, NOV.from, NOV.to);

  it("puts advances not invoiced in the same month in 11A, by place of supply and rate", () => {
    expect(t.at).toEqual([
      { pos: "24", splyTy: "INTRA", rt: 18, adAmt: 10000, iamt: 0, camt: 900, samt: 900, csamt: 0 },
      { pos: "27", splyTy: "INTER", rt: 18, adAmt: 10000, iamt: 1800, camt: 0, samt: 0, csamt: 0 },
    ]);
  });
  it("puts earlier advances invoiced this month in 11B", () => {
    expect(t.atadj).toEqual([{ pos: "27", splyTy: "INTER", rt: 18, adAmt: 20000, iamt: 3600, camt: 0, samt: 0, csamt: 0 }]);
  });
  it("nets 11A less 11B for GSTR-3B", () => {
    expect(advanceNet(t)).toEqual({ txval: 0, iamt: -1800, camt: 900, samt: 900, csamt: 0 });
  });
  it("writes the portal JSON shape", () => {
    expect(advanceJson(t.atadj)).toEqual([{ pos: "27", sply_ty: "INTER", itms: [{ rt: 18, ad_amt: 20000, iamt: 3600, camt: 0, samt: 0, csamt: 0 }] }]);
  });
  it("ignores advances without GST (goods)", () => {
    expect(advanceTables([adv("2026-11-05", 5000, false, null, 0)], NOV.from, NOV.to)).toEqual({ at: [], atadj: [] });
  });
  it("reaches GSTR-1 JSON (at, txpd) and GSTR-3B 3.1(a)", () => {
    const g = buildGstr1([], [], "24", [], t);
    const json = gstr1Json(g, "24AAPFU0939F1Z5", "112026") as Record<string, unknown>;
    expect(json.at).toHaveLength(2);
    expect(json.txpd).toHaveLength(1);
    const r = buildGstr3b({ sales: [], creditNotes: [], purchases: [], debitNotes: [], expenses: [], advances: t }, "24");
    expect(r.a).toEqual({ txval: 0, iamt: -1800, camt: 900, samt: 900, csamt: 0 });
    const empty = gstr1Json(buildGstr1([], [], "24"), "24AAPFU0939F1Z5", "112026") as Record<string, unknown>;
    expect(empty.at).toBeUndefined();
  });
});
