// GSTR-2A: the auto-drafted statement of purchases built from what suppliers filed in their GSTR-1. Unlike 2B it
// changes when suppliers file late, so it is matched with the same engine as 2B (src/lib/gst-math.ts reconcile). Pure.

import { normaliseGstin, round2 } from "@/lib/gst";
import type { TwoBInvoice } from "@/lib/gst-math";

const num = (v: unknown) => (typeof v === "number" ? v : Number(v) || 0);

function parseDmy(s: unknown): Date | null {
  const m = /^(\d{2})-(\d{2})-(\d{4})$/.exec(String(s ?? ""));
  return m ? new Date(Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1]))) : null;
}

type Rec = Record<string, unknown>;
const arr = (v: unknown) => (Array.isArray(v) ? (v as Rec[]) : []);

/**
 * Reads the B2B invoices (and, as negative amounts, the credit notes) from a GSTR-2A JSON file downloaded from the GST
 * portal: { gstin, fp, b2b: [{ ctin, inv: [{ inum, idt, val, itms: [{ itm_det: { txval, iamt, camt, samt, csamt } }] }] }],
 * cdn: [{ ctin, nt: [...] }] }. Some downloads wrap it in { data: ... }.
 */
export function parse2a(json: unknown): { gstin: string; period: string; invoices: TwoBInvoice[] } {
  const root = (json ?? {}) as Rec;
  const data = ((root.data as Rec) ?? root) as Rec;
  const invoices: TwoBInvoice[] = [];
  const read = (sup: Rec, docs: Rec[], noKey: string, dateKey: string, sign: number) => {
    for (const i of docs) {
      const items = arr(i.itms).map((it) => ((it.itm_det as Rec) ?? it) as Rec);
      const sum = (k: string) => round2(sign * items.reduce((s, it) => s + num(it[k]), 0));
      invoices.push({
        ctin: normaliseGstin(String(sup.ctin ?? "")),
        supplier: String(sup.trdnm ?? sup.cname ?? ""),
        inum: String(i[noKey] ?? ""),
        date: parseDmy(i[dateKey]),
        val: round2(sign * num(i.val)),
        txval: sum("txval"),
        iamt: sum("iamt"),
        camt: sum("camt"),
        samt: sum("samt"),
        csamt: sum("csamt"),
      });
    }
  };
  for (const sup of arr(data.b2b)) read(sup, arr(sup.inv), "inum", "idt", 1);
  for (const sup of arr(data.cdn)) {
    for (const n of arr(sup.nt)) read(sup, [n], "nt_num", "nt_dt", String(n.ntty ?? "C") === "D" ? 1 : -1);
  }
  return { gstin: String(data.gstin ?? ""), period: String(data.fp ?? data.rtnprd ?? ""), invoices };
}
