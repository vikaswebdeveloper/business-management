import "server-only";
import { cache } from "react";
import { db } from "@/lib/db";
import type { DateRange } from "@/lib/dates";
import { addDays, utc } from "@/lib/dates";
import { ZERO_BOOKS, depreciation, fyStartOf, journalPnl, type AssetMove, type BooksPnl } from "@/lib/books-math";

// Ledger accounts and journal vouchers as they feed the profit and loss account. Kept apart from queries.ts so the
// summary can use it without the two modules importing each other.

const n = (v: unknown) => (v === null || v === undefined ? 0 : Number(v));

export const BOOKS_START = utc(2000, 0, 1);

/** Every ledger account of the business. Fetched once per request. */
export const getLedgerAccounts = cache(async () =>
  db.ledgerAccount.findMany({ orderBy: [{ group: "asc" }, { name: "asc" }] }),
);

export type FixedAsset = { id: number; name: string; rate: number; opening: number; openingDate: Date; moves: AssetMove[] };

/** Fixed asset accounts with every journal that added to or took from them. Fetched once per request. */
const allFixedAssets = cache(async (): Promise<FixedAsset[]> => {
  const accounts = (await getLedgerAccounts()).filter((a) => a.group === "FIXED_ASSET");
  if (!accounts.length) return [];
  const ids = accounts.map((a) => a.id);
  const journals = await db.journal.findMany({
    where: { OR: [{ debitAccountId: { in: ids } }, { creditAccountId: { in: ids } }] },
    select: { date: true, amount: true, debitAccountId: true, creditAccountId: true },
  });
  return accounts.map((a) => {
    const moves: AssetMove[] = [];
    for (const j of journals) {
      if (j.debitAccountId === a.id) moves.push({ date: j.date, amount: n(j.amount) });
      if (j.creditAccountId === a.id) moves.push({ date: j.date, amount: -n(j.amount) });
    }
    // the opening value stands at the start of the financial year in which the account (or its first voucher) began
    const first = Math.min(a.createdAt.getTime(), ...moves.map((m) => m.date.getTime()));
    return { id: a.id, name: a.name, rate: n(a.depreciationRate), opening: n(a.openingBalance), openingDate: fyStartOf(new Date(first)), moves };
  });
});

/** Fixed assets with only the vouchers up to `to` (the opening date stays the same whatever the date). */
export async function fixedAssets(to: Date): Promise<FixedAsset[]> {
  const all = await allFixedAssets();
  return all.map((a) => ({ ...a, moves: a.moves.filter((m) => m.date.getTime() <= to.getTime()) }));
}

/** Depreciation of every fixed asset between two dates (both included). */
export async function depreciationFor(r: DateRange): Promise<{ total: number; byAsset: Map<number, number> }> {
  const assets = await fixedAssets(r.to);
  const byAsset = new Map<number, number>();
  let total = 0;
  for (const a of assets) {
    const d = depreciation(a, r.from, r.to);
    byAsset.set(a.id, d);
    total += d;
  }
  return { total: Math.round(total * 100) / 100, byAsset };
}

/**
 * Other income, other expenses and depreciation from the books, for each of several periods (one database round trip
 * for all of them, so the monthly table can use it too).
 */
export async function booksPnlFor(ranges: DateRange[]): Promise<BooksPnl[]> {
  const accounts = await getLedgerAccounts();
  if (!accounts.length || !ranges.length) return ranges.map(() => ZERO_BOOKS);
  const group = new Map(accounts.map((a) => [a.id, a.group]));
  const from = new Date(Math.min(...ranges.map((r) => r.from.getTime())));
  const to = new Date(Math.max(...ranges.map((r) => r.to.getTime())));
  const [journals, assets] = await Promise.all([
    db.journal.findMany({ where: { date: { gte: from, lte: to } }, select: { date: true, amount: true, debitAccountId: true, creditAccountId: true } }),
    fixedAssets(to),
  ]);
  return ranges.map((r) => {
    const inRange = journals
      .filter((j) => j.date.getTime() >= r.from.getTime() && j.date.getTime() <= r.to.getTime())
      .map((j) => ({ debitGroup: group.get(j.debitAccountId) ?? "", creditGroup: group.get(j.creditAccountId) ?? "", amount: n(j.amount) }));
    const dep = assets.reduce((s, a) => s + depreciation(a, r.from, r.to), 0);
    return journalPnl(inRange, dep);
  });
}

/** Other income, other expenses and depreciation from the books for one period. */
export async function booksPnl(r: DateRange): Promise<BooksPnl> {
  return (await booksPnlFor([r]))[0];
}

/** The day before a date (for "up to the end of last year"). */
export const dayBefore = (d: Date) => addDays(d, -1);
