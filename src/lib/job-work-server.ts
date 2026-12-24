import "server-only";
import { cache } from "react";
import { db } from "@/lib/db";
import type { Tx } from "@/lib/action-helpers";
import { docBase, nextSeq } from "@/lib/gst-server";
import { uqcOf } from "@/lib/gst-math";
import { gstinWhere, type GstinSel } from "@/lib/branches";
import { onlyJobWork, type JwChallan, type JwReceipt } from "@/lib/job-work";

const num = (v: unknown) => Number(String(v ?? 0)) || 0;

/** Every job work challan and every receipt of goods back, of one GSTIN ("all" for every GSTIN). */
export const loadJobWork = cache(async (sel: GstinSel = "all"): Promise<{ challans: JwChallan[]; receipts: JwReceipt[] }> => {
  const g = gstinWhere(sel);
  const [out, inc] = await Promise.all([
    db.outgoing.findMany({
      where: { ...onlyJobWork, ...g },
      orderBy: [{ date: "asc" }, { id: "asc" }],
      include: { party: { select: { name: true, gstin: true, stateCode: true, state: true } }, lines: { include: { item: { select: { name: true, unit: true } } } } },
    }),
    db.incoming.findMany({ where: { jobWorkOutgoingId: { not: null }, ...g }, orderBy: [{ date: "asc" }, { id: "asc" }], include: { lines: { select: { itemId: true, quantity: true } } } }),
  ]);
  const challans: JwChallan[] = out.map((o) => ({
    id: o.id,
    date: o.date,
    challanNo: o.challanNo || `#${o.id}`,
    partyName: o.party.name,
    partyGstin: o.party.gstin,
    partyState: o.party.stateCode || (o.party.gstin ? o.party.gstin.slice(0, 2) : null) || o.party.state,
    lines: o.lines.map((l) => ({ itemId: l.itemId, itemName: l.item.name, hsn: l.hsn, uqc: uqcOf(l.item.unit), quantity: num(l.quantity), rate: num(l.rate), amount: num(l.amount), gstRate: num(l.gstRate) })),
  }));
  const receipts: JwReceipt[] = inc.map((i) => ({ id: i.id, date: i.date, refNo: i.billNo || `#${i.id}`, challanId: i.jobWorkOutgoingId!, lines: i.lines.map((l) => ({ itemId: l.itemId, quantity: num(l.quantity) })) }));
  return { challans, receipts };
});

/** Next job work challan number, per financial year (JW/26-27/0001). Locked per business so two saves take turns. */
export async function nextChallanNo(tx: Tx, businessId: number, date: Date): Promise<string> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(${businessId}::int, ${4}::int)`;
  const base = docBase("JW", date);
  const rows = await tx.outgoing.findMany({ where: { ...onlyJobWork, challanNo: { startsWith: base } }, select: { challanNo: true } });
  return `${base}${String(nextSeq(rows.map((r) => r.challanNo), base)).padStart(4, "0")}`;
}
