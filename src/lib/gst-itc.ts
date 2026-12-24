// Input tax credit rules: reversal of common credit used for exempt supplies (rules 42 and 43), reversal when a
// supplier is not paid within 180 days (section 16(2) and rule 37) and its reclaim once paid, and how these change
// GSTR-3B table 4. Pure functions.

import { round2 } from "@/lib/gst";
import { addTax, setOff, ZERO, type Gstr3b, type Heads, type Tax } from "@/lib/gst-math";

const DAY = 86400000;

// ------------------------------------------------------------------ rule 42 and 43

export type Rule42Input = {
  /** C2: common input tax credit of the period (used for both taxable and exempt supplies) */
  common: Tax;
  /** E: exempt turnover of the period (exempt, nil rated and non-GST supplies) */
  exemptTurnover: number;
  /** F: total turnover of the period */
  totalTurnover: number;
  /** D2: 5% of the common credit when inputs are also used for non-business purposes */
  nonBusiness?: boolean;
};

export type Rule42Result = { share: number; d1: Tax; d2: Tax; reversal: Tax; eligible: Tax };

const scale = (t: Tax, f: number): Tax => ({ txval: 0, iamt: round2(t.iamt * f), camt: round2(t.camt * f), samt: round2(t.samt * f), csamt: round2(t.csamt * f) });

/** Rule 42: D1 = C2 x E / F is reversed, and D2 = 5% of C2 when there is non-business use. The rest is eligible. */
export function rule42(input: Rule42Input): Rule42Result {
  const share = input.totalTurnover > 0 ? Math.min(1, Math.max(0, input.exemptTurnover / input.totalTurnover)) : 0;
  const d1 = scale(input.common, share);
  const d2 = input.nonBusiness ? scale(input.common, 0.05) : { ...ZERO };
  const reversal = addTax(d1, d2);
  return { share: round2(share * 100) / 100, d1, d2, reversal, eligible: addTax({ ...input.common, txval: 0 }, reversal, -1) };
}

/**
 * Rule 43: credit on capital goods used for both taxable and exempt supplies is spread over 60 months. Each month
 * Tm = Tc / 60, and Te = Tm x E / F is reversed.
 */
export function rule43(capitalGoodsItc: number, exemptTurnover: number, totalTurnover: number): { monthly: number; reversal: number } {
  const monthly = round2(capitalGoodsItc / 60);
  const share = totalTurnover > 0 ? Math.min(1, Math.max(0, exemptTurnover / totalTurnover)) : 0;
  return { monthly, reversal: round2(monthly * share) };
}

// ------------------------------------------------------------------ 180 days

export type Bill = { id: number; partyId: number; date: Date; amount: number; tax: Tax; itcReversed: number; itcReversedAt: Date | null; no: string; partyName: string };

export type BillStatus = Bill & {
  unpaid: number;
  ageDays: number;
  /** tax to reverse now: the bill's credit in proportion to the unpaid part */
  toReverse: number;
  /** a reversal already recorded and the bill since paid in full: the credit can be claimed again */
  reclaimable: boolean;
};

const taxSum = (t: Tax) => round2(t.iamt + t.camt + t.samt + t.csamt);

/**
 * Settles each supplier's payments against their bills, oldest first (after any opening balance owed), and lists the
 * bills with an unpaid part. `paid` per supplier is everything that settles bills: payments, TDS and debit notes.
 */
export function billStatus(bills: Bill[], paid: Map<number, number>, openingOwed: Map<number, number>, today: Date): BillStatus[] {
  const left = new Map<number, number>();
  for (const [p, v] of paid) left.set(p, round2(v - Math.max(0, openingOwed.get(p) ?? 0)));
  const out: BillStatus[] = [];
  for (const b of [...bills].sort((x, y) => x.date.getTime() - y.date.getTime() || x.id - y.id)) {
    const avail = Math.max(0, left.get(b.partyId) ?? 0);
    const settled = Math.min(avail, b.amount);
    left.set(b.partyId, round2((left.get(b.partyId) ?? 0) - settled));
    const unpaid = round2(b.amount - settled);
    const ageDays = Math.floor((today.getTime() - b.date.getTime()) / DAY);
    const tax = taxSum(b.tax);
    const toReverse = b.itcReversed > 0 || unpaid <= 0 || ageDays <= 180 || b.amount <= 0 ? 0 : round2((tax * unpaid) / b.amount);
    out.push({ ...b, unpaid, ageDays, toReverse, reclaimable: b.itcReversed > 0 && unpaid <= 0 });
  }
  return out;
}

/** A recorded reversal split over the tax heads in the same proportion as the bill's tax. */
export function splitByHeads(amount: number, tax: Tax): Tax {
  const total = taxSum(tax);
  if (!total || !amount) return { ...ZERO };
  return scale(tax, amount / total);
}

// ------------------------------------------------------------------ GSTR-3B table 4

export type ItcAdjustments = {
  /** rule 42 and 43 reversal recorded for the period: goes into 4 (B)(1) with section 17(5) */
  rule42: Tax;
  /** reversed for suppliers not paid in 180 days (rule 37): 4 (B)(2) */
  rule37: Tax;
  /** reclaimed after paying those suppliers: added back in 4 (A)(5), shown in 4 (D)(1) */
  reclaimed: Tax;
};

export type Gstr3bAdjusted = Gstr3b & { itcReversedOthers: Tax; itcReclaimed: Tax; itcRule42: Tax };

const nonNeg = (h: Heads): Heads => ({ i: Math.max(0, h.i), c: Math.max(0, h.c), s: Math.max(0, h.s), cs: Math.max(0, h.cs) });
const heads = (t: Tax): Heads => ({ i: t.iamt, c: t.camt, s: t.samt, cs: t.csamt });

/** Applies the recorded reversals and reclaims to a GSTR-3B and works out the tax payment again. */
export function applyItcAdjustments(r: Gstr3b, adj: ItcAdjustments | null): Gstr3bAdjusted {
  if (!adj) return { ...r, itcReversedOthers: { ...ZERO }, itcReclaimed: { ...ZERO }, itcRule42: { ...ZERO } };
  const itcOther = addTax(r.itcOther, adj.reclaimed);
  const itcReversed = addTax(r.itcReversed, adj.rule42);
  const itcNet = addTax(addTax(addTax(r.itcNet, adj.reclaimed), adj.rule42, -1), adj.rule37, -1);
  return {
    ...r,
    itcOther,
    itcReversed,
    itcNet,
    itcReversedOthers: adj.rule37,
    itcReclaimed: adj.reclaimed,
    itcRule42: adj.rule42,
    setOff: setOff(r.setOff.liability, nonNeg(heads(itcNet))),
  };
}

/** Puts the adjusted figures into the GSTR-3B JSON made by gstr3bJson. */
export function patchGstr3bJson<T extends { itc_elg: { itc_avl: { ty: string }[]; itc_rev: { ty: string }[]; itc_net: unknown } }>(json: T, r: Gstr3bAdjusted): T {
  const itc = (x: Tax) => ({ iamt: x.iamt, camt: x.camt, samt: x.samt, csamt: x.csamt });
  return {
    ...json,
    itc_elg: {
      ...json.itc_elg,
      itc_avl: json.itc_elg.itc_avl.map((x) => (x.ty === "OTH" ? { ty: "OTH", ...itc(r.itcOther) } : x)),
      itc_rev: json.itc_elg.itc_rev.map((x) => (x.ty === "RUL" ? { ty: "RUL", ...itc(r.itcReversed) } : x.ty === "OTH" ? { ty: "OTH", ...itc(r.itcReversedOthers) } : x)),
      itc_net: itc(r.itcNet),
    },
  };
}
