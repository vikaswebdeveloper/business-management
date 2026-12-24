import { financialYear, formatInvoiceNo } from "@/lib/gst";

// Quotations (to clients) and purchase orders (to suppliers). They are not accounting entries: nothing here touches
// stock, balances, profit or the GST returns until an order is converted into a sale or a purchase.

export type OrderKind = "QUOTE" | "PO";
export type OrderStatus = "OPEN" | "ACCEPTED" | "REJECTED" | "CONVERTED" | "CANCELLED";

export const ORDER_KINDS: Record<
  OrderKind,
  { prefix: string; side: "sale" | "purchase"; partyType: "CLIENT" | "SUPPLIER"; label: string; plural: string; path: string; print: string; entity: string; lockKind: number }
> = {
  QUOTE: { prefix: "QT", side: "sale", partyType: "CLIENT", label: "Quotation", plural: "Quotations", path: "/quotations", print: "/print/quotation", entity: "quotation", lockKind: 10 },
  PO: { prefix: "PO", side: "purchase", partyType: "SUPPLIER", label: "Purchase order", plural: "Purchase orders", path: "/purchase-orders", print: "/print/purchase-order", entity: "purchaseOrder", lockKind: 11 },
};

export const ORDER_STATUSES: { value: OrderStatus; label: string }[] = [
  { value: "OPEN", label: "Open" },
  { value: "ACCEPTED", label: "Accepted" },
  { value: "REJECTED", label: "Rejected" },
  { value: "CONVERTED", label: "Converted" },
  { value: "CANCELLED", label: "Cancelled" },
];

export const statusLabel = (s: string) => ORDER_STATUSES.find((x) => x.value === s)?.label ?? s;

/** Only open or accepted orders can still change: converted ones are read-only, rejected and cancelled ones can reopen. */
export const isEditable = (s: string) => s === "OPEN" || s === "ACCEPTED";
export const canConvert = (s: string) => s === "OPEN" || s === "ACCEPTED";

/** Status changes a person can make by hand (conversion has its own action). */
export function canSetStatus(from: string, to: OrderStatus): boolean {
  if (from === "CONVERTED" || to === "CONVERTED" || from === to) return false;
  if (to === "OPEN") return from === "REJECTED" || from === "CANCELLED" || from === "ACCEPTED";
  if (to === "ACCEPTED" || to === "REJECTED") return from === "OPEN" || (from === "ACCEPTED" && to === "REJECTED");
  return to === "CANCELLED" && (from === "OPEN" || from === "ACCEPTED");
}

/** Prefix of the number series: QT and PO, or QT/PO followed by a branch's own prefix (each GSTIN keeps its own series). */
export function orderPrefix(kind: OrderKind, branchPrefix?: string | null): string {
  const base = ORDER_KINDS[kind].prefix;
  const extra = (branchPrefix ?? "").replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  return (extra ? `${base}${extra}` : base).slice(0, 6);
}

/** "QT/26-27/" for a quotation in 2026-27: the part of the number before the running count. */
export function orderBase(prefix: string, date: Date): string {
  return formatInvoiceNo(prefix, financialYear(date), 1).replace(/\d+$/, "");
}

/** The next number after the existing ones in the same series, e.g. QT/26-27/0004 after QT/26-27/0003. */
export function nextOrderNo(existing: string[], base: string): string {
  let max = 0;
  for (const no of existing) {
    if (!no.startsWith(base)) continue;
    const n = Number.parseInt(no.slice(base.length), 10);
    if (Number.isFinite(n) && n > max) max = n;
  }
  return `${base}${String(max + 1).padStart(4, "0")}`;
}

type Num = number | string | { toString(): string } | null | undefined;
const num = (v: Num) => Number(v === null || v === undefined ? 0 : String(v));

export type ConvertSource = {
  kind: OrderKind;
  orderNo: string;
  partyId: number;
  partyGstType: string;
  placeOfSupply: string | null;
  branchId: number | null;
  note: string | null;
  taxable: Num;
  cgst: Num;
  sgst: Num;
  igst: Num;
  cess: Num;
  roundOff: Num;
  amount: Num;
  lines: { itemId: number; quantity: Num; rate: Num; discountPct: Num; gstRate: Num }[];
};

/**
 * The form a converted order is saved through (the same checks and tax as a sale or purchase typed by hand).
 * The order keeps no LUT or reverse charge flag, so they are read back from its figures: an LUT export has taxable lines
 * with a rate but no tax; a reverse charge bill keeps the tax but bills only the taxable value.
 */
export function conversionFields(o: ConvertSource, date: string): [string, string][] {
  const tax = num(o.cgst) + num(o.sgst) + num(o.igst) + num(o.cess);
  const fields: [string, string][] = [
    ["date", date],
    ["partyId", String(o.partyId)],
    ["branchId", o.branchId ? String(o.branchId) : "main"],
  ];
  if (o.placeOfSupply) fields.push(["placeOfSupply", o.placeOfSupply]);
  for (const l of o.lines) {
    fields.push(["line_itemId", String(l.itemId)], ["line_quantity", String(num(l.quantity))], ["line_rate", String(num(l.rate))]);
    fields.push(["line_discount", num(l.discountPct) ? String(num(l.discountPct)) : ""]);
  }
  const from = `From ${ORDER_KINDS[o.kind].label.toLowerCase()} ${o.orderNo}`;
  fields.push(["note", o.note ? `${from}. ${o.note}` : from]);
  if (o.kind === "QUOTE") {
    fields.push(["challanNo", o.orderNo], ["status", "DELIVERED"]);
    const zeroRatedParty = o.partyGstType === "SEZ" || o.partyGstType === "OVERSEAS";
    if (zeroRatedParty && tax === 0 && o.lines.some((l) => num(l.gstRate) > 0)) fields.push(["lut", "on"]);
  } else {
    fields.push(["billNo", ""]);
  }
  const billed = num(o.amount) - num(o.roundOff);
  // (an import from abroad is also billed at the taxable value, but that is IGST at customs, not reverse charge)
  if (tax > 0 && o.partyGstType !== "OVERSEAS" && Math.abs(billed - num(o.taxable)) < 0.01) fields.push(["reverseCharge", "on"]);
  return fields;
}
