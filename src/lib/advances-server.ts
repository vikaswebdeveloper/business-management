import "server-only";
import { db } from "@/lib/db";
import { advanceTables, type AdvanceRec, type AdvanceTables } from "@/lib/advances";

const n = (v: unknown) => Number(v ?? 0) || 0;

/**
 * Advances with GST for the returns of the period from..to: those received in the period, and those received earlier
 * but adjusted against an invoice dated in the period. Bounced cheques do not count. An advance whose invoice was
 * cancelled counts as not adjusted (the scoped db hides cancelled invoices).
 */
export async function loadAdvances(from: Date, to: Date): Promise<AdvanceTables> {
  const base = { advance: true, direction: "IN", chequeStatus: { not: "BOUNCED" } } as const;
  const [inPeriod, earlierAdjusted] = await Promise.all([
    db.payment.findMany({ where: { ...base, date: { gte: from, lte: to } } }),
    db.payment.findMany({ where: { ...base, date: { lt: from }, adjustedOutgoingId: { not: null } } }),
  ]);
  const all = [...inPeriod, ...earlierAdjusted];
  const ids = [...new Set(all.map((p) => p.adjustedOutgoingId).filter((x): x is number => !!x))];
  const invoices = ids.length ? await db.outgoing.findMany({ where: { id: { in: ids } }, select: { id: true, date: true } }) : [];
  const dateOf = new Map(invoices.map((o) => [o.id, o.date]));
  const list: AdvanceRec[] = all.map((p) => ({
    date: p.date,
    pos: p.placeOfSupply ?? "",
    rate: n(p.advanceGstRate),
    interState: n(p.advanceIgst) > 0,
    taxable: n(p.advanceTaxable),
    cgst: n(p.advanceCgst),
    sgst: n(p.advanceSgst),
    igst: n(p.advanceIgst),
    cess: n(p.advanceCess),
    adjustedDate: p.adjustedOutgoingId ? (dateOf.get(p.adjustedOutgoingId) ?? null) : null,
  }));
  return advanceTables(list, from, to);
}
