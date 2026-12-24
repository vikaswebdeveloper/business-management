import { round2 } from "@/lib/gst";

// Job work: goods sent to a job worker on a delivery challan (no sale, no tax) and received back after processing.
// The goods stay the business's own, so a job work challan counts nowhere in sales, profit, party balances or GSTR-1,
// and stock does not move. Reads of sales and purchases hide job work rows unless the query asks for them (see
// src/lib/tenant.ts). Form ITC-04 reports the goods sent and received back. Inputs not back within 1 year (capital
// goods 3 years) count as supplied on the day they were sent, so the list of goods still with job workers warns.
// Pure functions only.

/** Where filter: sales that are not job work challans (tenant reads add it by default). */
export const notJobWork = { jobWork: false } as const;
/** Where filter: sale lines whose sale is not a job work challan. */
export const notJobWorkLine = { outgoing: { jobWork: false } } as const;
/** Where filter: purchases that are not goods received back from a job worker. */
export const notJobWorkReturn = { jobWorkOutgoingId: null } as const;
/** Where filter: only job work challans. */
export const onlyJobWork = { jobWork: true } as const;

/** Days after which goods still with the job worker count as supplied: inputs 1 year, capital goods 3 years. */
export const DEEMED_SUPPLY_DAYS = { inputs: 365, capital: 365 * 3 } as const;

export type JwLine = { itemId: number; itemName: string; hsn: string | null; uqc: string; quantity: number; rate: number; amount: number; gstRate: number };
export type JwChallan = { id: number; date: Date; challanNo: string; partyName: string; partyGstin: string | null; partyState: string | null; lines: JwLine[] };
export type JwReceipt = { id: number; date: Date; refNo: string; challanId: number; lines: { itemId: number; quantity: number }[] };

export type Itc04Sent = { challanNo: string; date: Date; jobWorker: string; gstin: string; state: string; hsn: string; description: string; uqc: string; qty: number; taxable: number; rate: number };
export type Itc04Received = { challanNo: string; challanDate: Date; jobWorker: string; gstin: string; state: string; refNo: string; date: Date; description: string; uqc: string; qty: number };
export type Outstanding = { challanId: number; challanNo: string; date: Date; jobWorker: string; itemId: number; itemName: string; uqc: string; sent: number; received: number; pending: number; value: number; days: number; overdue: boolean };

const DAY = 86_400_000;
const inRange = (d: Date, from: Date, to: Date) => d.getTime() >= from.getTime() && d.getTime() <= to.getTime();

/** Quantity received back per challan and item. */
function receivedBy(receipts: JwReceipt[], upTo?: Date): Map<string, number> {
  const m = new Map<string, number>();
  for (const r of receipts) {
    if (upTo && r.date.getTime() > upTo.getTime()) continue;
    for (const l of r.lines) {
      const k = `${r.challanId}|${l.itemId}`;
      m.set(k, round2((m.get(k) ?? 0) + l.quantity));
    }
  }
  return m;
}

/**
 * ITC-04 for a period: table 4 (goods sent to job workers in the period) and table 5A (goods received back in the
 * period, against the original challan).
 */
export function buildItc04(challans: JwChallan[], receipts: JwReceipt[], from: Date, to: Date): { sent: Itc04Sent[]; received: Itc04Received[]; totals: { sentQty: number; sentValue: number; receivedQty: number } } {
  const sent: Itc04Sent[] = [];
  for (const c of challans) {
    if (!inRange(c.date, from, to)) continue;
    for (const l of c.lines) {
      sent.push({ challanNo: c.challanNo, date: c.date, jobWorker: c.partyName, gstin: c.partyGstin ?? "", state: c.partyState ?? "", hsn: l.hsn ?? "", description: l.itemName, uqc: l.uqc, qty: l.quantity, taxable: l.amount, rate: l.gstRate });
    }
  }
  const byId = new Map(challans.map((c) => [c.id, c]));
  const received: Itc04Received[] = [];
  for (const r of receipts) {
    if (!inRange(r.date, from, to)) continue;
    const c = byId.get(r.challanId);
    if (!c) continue;
    for (const l of r.lines) {
      const cl = c.lines.find((x) => x.itemId === l.itemId);
      received.push({ challanNo: c.challanNo, challanDate: c.date, jobWorker: c.partyName, gstin: c.partyGstin ?? "", state: c.partyState ?? "", refNo: r.refNo, date: r.date, description: cl?.itemName ?? `Item ${l.itemId}`, uqc: cl?.uqc ?? "OTH", qty: l.quantity });
    }
  }
  const sum = (xs: number[]) => round2(xs.reduce((s, x) => s + x, 0));
  return { sent, received, totals: { sentQty: sum(sent.map((s) => s.qty)), sentValue: sum(sent.map((s) => s.taxable)), receivedQty: sum(received.map((r) => r.qty)) } };
}

/**
 * Goods still with job workers on `asOf`, per challan line, with their value at the challan rate and how long they
 * have been away. overdue: past the deemed-supply limit (inputs 1 year).
 */
export function outstanding(challans: JwChallan[], receipts: JwReceipt[], asOf: Date, limitDays: number = DEEMED_SUPPLY_DAYS.inputs): Outstanding[] {
  const got = receivedBy(receipts, asOf);
  const out: Outstanding[] = [];
  for (const c of challans) {
    if (c.date.getTime() > asOf.getTime()) continue;
    for (const l of c.lines) {
      const received = got.get(`${c.id}|${l.itemId}`) ?? 0;
      const pending = round2(l.quantity - received);
      if (pending <= 0) continue;
      const days = Math.floor((asOf.getTime() - c.date.getTime()) / DAY);
      out.push({ challanId: c.id, challanNo: c.challanNo, date: c.date, jobWorker: c.partyName, itemId: l.itemId, itemName: l.itemName, uqc: l.uqc, sent: l.quantity, received, pending, value: round2(pending * l.rate), days, overdue: days > limitDays });
    }
  }
  return out.sort((a, b) => b.days - a.days || a.challanNo.localeCompare(b.challanNo));
}

/**
 * Checks goods typed in as received back against a challan: each item must be on the challan, and no more can come
 * back than is still pending. Returns the reason it cannot be saved, or null.
 */
export function receiptError(challan: Pick<JwChallan, "id" | "lines">, receipts: JwReceipt[], lines: { itemId: number; quantity: number }[], editingId?: number): string | null {
  if (!lines.length) return "Add at least one item received back";
  const got = receivedBy(receipts.filter((r) => r.id !== editingId && r.challanId === challan.id));
  const want = new Map<number, number>();
  for (const l of lines) {
    if (!(l.quantity > 0)) return "Quantity must be more than 0";
    want.set(l.itemId, round2((want.get(l.itemId) ?? 0) + l.quantity));
  }
  for (const [itemId, q] of want) {
    const cl = challan.lines.find((x) => x.itemId === itemId);
    if (!cl) return "An item received back is not on the challan";
    const pending = round2(cl.quantity - (got.get(`${challan.id}|${itemId}`) ?? 0));
    if (q > pending + 1e-9) return `Only ${pending} of ${cl.itemName} is still with the job worker`;
  }
  return null;
}

export type Itc04Period = { key: string; label: string; from: Date; to: Date };

/**
 * ITC-04 periods of a financial year ("2026-27"): half-yearly (April to September, October to March) for annual
 * turnover above Rs 5 crore, otherwise once for the year.
 */
export function itc04Periods(fy: string): Itc04Period[] {
  const y = Number(fy.slice(0, 4));
  if (!/^\d{4}-\d{2}$/.test(fy) || !Number.isFinite(y)) return [];
  const utc = (yy: number, m: number, d: number) => new Date(Date.UTC(yy, m, d));
  return [
    { key: "H1", label: `April to September ${y}`, from: utc(y, 3, 1), to: utc(y, 8, 30) },
    { key: "H2", label: `October ${y} to March ${y + 1}`, from: utc(y, 9, 1), to: utc(y + 1, 2, 31) },
    { key: "Y", label: `Whole year ${fy}`, from: utc(y, 3, 1), to: utc(y + 1, 2, 31) },
  ];
}
