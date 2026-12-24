import { round2 } from "@/lib/gst";

// GST on advances received before the invoice (section 13 of the CGST Act, for services). Pure functions only.
//
// - Advances for goods carry no GST on receipt (Notification 66/2017-Central Tax): only advances for services do.
// - The amount received includes the tax, so the taxable value is worked back from it.
// - GSTR-1 table 11A (key "at"): advances received in the period that were not adjusted against an invoice in the
//   same period. Table 11B (key "txpd"): advances from an earlier period adjusted against an invoice in this period.
//   An advance received and invoiced in the same period appears in neither table.
// - GSTR-3B 3.1(a): tax on 11A is added to the outward liability and tax on 11B taken off it.

export type AdvanceTax = { taxable: number; cgst: number; sgst: number; igst: number; cess: number };

/** Tax inside an advance of `amount` (tax inclusive) at `ratePct`, split CGST and SGST or IGST. */
export function advanceTax(amount: number, ratePct: number, interState: boolean, cessPct = 0): AdvanceTax {
  if (!(amount > 0) || !(ratePct > 0)) return { taxable: round2(Math.max(0, amount)), cgst: 0, sgst: 0, igst: 0, cess: 0 };
  const taxable = round2(amount / (1 + (ratePct + cessPct) / 100));
  const cess = round2((taxable * cessPct) / 100);
  if (interState) return { taxable, cgst: 0, sgst: 0, igst: round2((taxable * ratePct) / 100), cess };
  const half = round2((taxable * ratePct) / 200);
  return { taxable, cgst: half, sgst: half, igst: 0, cess };
}

/** One advance, as read for the returns. adjustedDate: date of the invoice it was adjusted against, if any. */
export type AdvanceRec = {
  date: Date;
  pos: string;
  rate: number;
  interState: boolean;
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  cess: number;
  adjustedDate: Date | null;
};

/** A table 11A or 11B row: per place of supply and rate. */
export type AdvanceRow = { pos: string; splyTy: "INTRA" | "INTER"; rt: number; adAmt: number; iamt: number; camt: number; samt: number; csamt: number };
export type AdvanceTables = { at: AdvanceRow[]; atadj: AdvanceRow[] };
export const NO_ADVANCES: AdvanceTables = { at: [], atadj: [] };

const within = (d: Date | null, from: Date, to: Date) => !!d && d.getTime() >= from.getTime() && d.getTime() <= to.getTime();

/** Builds tables 11A and 11B for the period from..to (both inclusive, UTC midnight dates). */
export function advanceTables(list: AdvanceRec[], from: Date, to: Date): AdvanceTables {
  const at = new Map<string, AdvanceRow>();
  const atadj = new Map<string, AdvanceRow>();
  const add = (m: Map<string, AdvanceRow>, a: AdvanceRec) => {
    const splyTy = a.interState ? "INTER" : "INTRA";
    const key = `${a.pos}|${a.rate}|${splyTy}`;
    const r = m.get(key) ?? { pos: a.pos, splyTy, rt: a.rate, adAmt: 0, iamt: 0, camt: 0, samt: 0, csamt: 0 };
    m.set(key, {
      ...r,
      adAmt: round2(r.adAmt + a.taxable),
      iamt: round2(r.iamt + a.igst),
      camt: round2(r.camt + a.cgst),
      samt: round2(r.samt + a.sgst),
      csamt: round2(r.csamt + a.cess),
    });
  };
  for (const a of list) {
    if (!(a.rate > 0)) continue;
    const received = within(a.date, from, to);
    const adjusted = within(a.adjustedDate, from, to);
    if (received && !adjusted) add(at, a);
    else if (adjusted && a.date.getTime() < from.getTime()) add(atadj, a);
  }
  const sort = (m: Map<string, AdvanceRow>) => [...m.values()].sort((x, y) => x.pos.localeCompare(y.pos) || x.rt - y.rt);
  return { at: sort(at), atadj: sort(atadj) };
}

/** Net tax on advances for GSTR-3B 3.1(a): table 11A less table 11B. */
export function advanceNet(t: AdvanceTables): { txval: number; iamt: number; camt: number; samt: number; csamt: number } {
  const sum = (rows: AdvanceRow[], k: keyof Omit<AdvanceRow, "pos" | "splyTy" | "rt">) => rows.reduce((s, r) => s + r[k], 0);
  const net = (k: keyof Omit<AdvanceRow, "pos" | "splyTy" | "rt">) => round2(sum(t.at, k) - sum(t.atadj, k));
  return { txval: net("adAmt"), iamt: net("iamt"), camt: net("camt"), samt: net("samt"), csamt: net("csamt") };
}

/** Rows in the GSTR-1 portal JSON shape (the same for "at" and "txpd"). */
export function advanceJson(rows: AdvanceRow[]) {
  const byPos = new Map<string, AdvanceRow[]>();
  for (const r of rows) byPos.set(`${r.pos}|${r.splyTy}`, [...(byPos.get(`${r.pos}|${r.splyTy}`) ?? []), r]);
  return [...byPos.values()].map((list) => ({
    pos: list[0].pos,
    sply_ty: list[0].splyTy,
    itms: list.map((r) => ({ rt: r.rt, ad_amt: r.adAmt, iamt: r.iamt, camt: r.camt, samt: r.samt, csamt: r.csamt })),
  }));
}
