import "server-only";
import type { Tx } from "@/lib/action-helpers";
import { itemOn, toDatedRate, type DatedRate } from "@/lib/item-rates";

/** Dated rates of these items, by item id. */
export async function ratesFor(tx: Tx, itemIds: number[]): Promise<Map<number, DatedRate[]>> {
  const ids = [...new Set(itemIds)];
  const out = new Map<number, DatedRate[]>();
  if (!ids.length) return out;
  const rows = await tx.itemRate.findMany({ where: { itemId: { in: ids } }, orderBy: { fromDate: "asc" } });
  for (const r of rows) out.set(r.itemId, [...(out.get(r.itemId) ?? []), toDatedRate(r)]);
  return out;
}

/**
 * The items with the GST rate, cess percent and cess per unit in force on the entry's date. Used when an entry is
 * saved, before the tax is worked out, so an entry dated before a rate change keeps the old rate.
 */
export async function itemsOn<I extends { id: number; gstRate: unknown; cessRate: unknown; cessPerUnit?: unknown }>(tx: Tx, items: I[], date: Date | null | undefined): Promise<I[]> {
  if (!date || !items.length) return items;
  const rates = await ratesFor(tx, items.map((i) => i.id));
  if (!rates.size) return items;
  return items.map((i) => itemOn(i as unknown as { gstRate: string; cessRate: string }, rates.get(i.id) ?? [], date) as unknown as I);
}
