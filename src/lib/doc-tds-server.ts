import "server-only";
import { InputError, dateOf, str, type Tx } from "@/lib/action-helpers";
import { financialYearRange } from "@/lib/gst";
import { TDS_194Q_RATE, suggest194Q, taxAtRate, validRate } from "@/lib/tds";

const rateOf = (fd: FormData, key: string): number => {
  const v = str(fd, key);
  if (!v) return 0;
  const n = Number(v);
  if (!validRate(n)) throw new InputError("Rate must be between 0 and 20%");
  return n;
};

/** TCS collected on a sale: a rate on the invoice total (including GST). The client owes amount + tcs. */
export function saleTcs(fd: FormData, amount: string): { tcs: string; tcsRate: string } {
  const rate = rateOf(fd, "tcsRate");
  return { tcs: taxAtRate(Number(amount), rate).toFixed(2), tcsRate: String(rate) };
}

/**
 * TDS we deduct on a purchase. A typed amount wins; otherwise, with "Deduct TDS under 194Q" ticked, 0.1% on the part
 * of this financial year's purchases from the supplier (taxable value, before this bill) above Rs 50 lakh.
 * The supplier is then owed the bill less the TDS.
 */
export async function purchaseTds(
  tx: Tx,
  fd: FormData,
  doc: { partyId: number; taxable: string; amount: string; id: number | null },
): Promise<{ tds: string; tdsRate: string }> {
  const typed = str(fd, "tdsAmount");
  if (typed) {
    const n = Number(typed);
    if (!Number.isFinite(n) || n < 0) throw new InputError("TDS must be a positive number");
    if (n > Number(doc.amount)) throw new InputError("TDS cannot be more than the bill");
    return { tds: n.toFixed(2), tdsRate: "0" };
  }
  if (fd.get("tds194q") !== "on") return { tds: "0", tdsRate: "0" };
  const date = dateOf(fd);
  const fy = financialYearRange(date);
  const from = new Date(Date.UTC(fy.from.getFullYear(), fy.from.getMonth(), fy.from.getDate()));
  const earlier = await tx.incoming.aggregate({
    where: {
      partyId: doc.partyId,
      date: { gte: from, lte: date },
      ...(doc.id !== null ? { id: { not: doc.id } } : {}),
    },
    _sum: { taxable: true },
  });
  const before = Number(earlier._sum.taxable ?? 0);
  return { tds: suggest194Q(before, Number(doc.taxable)).toFixed(2), tdsRate: String(TDS_194Q_RATE) };
}
