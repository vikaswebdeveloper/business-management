import "server-only";
import { db } from "@/lib/db";
import type { DocGoods } from "@/lib/statement-particulars";

/** HSN codes of every bill and return of a party, keyed like statement entries ("b<id>", "r<id>"). */
export async function getStatementGoods(partyId: number, isClient: boolean): Promise<Map<string, DocGoods>> {
  const lineSelect = { hsn: true, item: { select: { name: true, hsn: true } } } as const;
  const [bills, returns] = await Promise.all([
    isClient
      ? db.outgoing.findMany({ where: { partyId }, select: { id: true, lines: { select: lineSelect } } })
      : db.incoming.findMany({ where: { partyId }, select: { id: true, lines: { select: lineSelect } } }),
    db.returnDoc.findMany({ where: { partyId }, select: { id: true, lines: { select: lineSelect } } }),
  ]);
  const map = new Map<string, DocGoods>();
  const goods = (lines: { hsn: string | null; item: { name: string; hsn: string | null } }[]): DocGoods =>
    lines.map((l) => ({ hsn: l.hsn, itemHsn: l.item.hsn, itemName: l.item.name }));
  for (const b of bills) map.set(`b${b.id}`, goods(b.lines));
  for (const r of returns) map.set(`r${r.id}`, goods(r.lines));
  return map;
}
