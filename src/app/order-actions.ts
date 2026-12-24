"use server";

import { isOwner, requireOwner, requireUser } from "@/lib/auth";
import { audit, itemsText, snapshot } from "@/lib/audit";
import type { ActionState } from "@/lib/action-types";
import { InputError, assertOwned, dateOf, intId, oneOf, parseLines, run, str, type LineInput, type Tx } from "@/lib/action-helpers";
import { lineAmount } from "@/lib/money";
import { GST_STATES } from "@/lib/gst";
import { computeDocTax } from "@/lib/gst-server";
import { branchFromForm } from "@/lib/branches-server";
import { todayDate, toISODate } from "@/lib/dates";
import { db } from "@/lib/db";
import { saveIncoming, saveOutgoing } from "@/app/actions";
import {
  ORDER_KINDS,
  canConvert,
  canSetStatus,
  conversionFields,
  isEditable,
  nextOrderNo,
  orderBase,
  orderPrefix,
  statusLabel,
  type OrderKind,
  type OrderStatus,
} from "@/lib/orders";

const idOf = (fd: FormData): number | null => {
  const v = fd.get("id");
  const n = typeof v === "string" ? Number.parseInt(v, 10) : NaN;
  return Number.isFinite(n) ? n : null;
};

/** Staff quote and order at the price list with no discount, the same as on sales and purchases. */
async function fixRates(tx: Tx, lines: LineInput[], kind: OrderKind, role: string): Promise<LineInput[]> {
  if (isOwner({ role })) return lines;
  const items = await tx.item.findMany({ where: { id: { in: lines.map((l) => l.itemId) } } });
  const price = new Map(items.map((i) => [i.id, String(kind === "QUOTE" ? i.defaultRate : i.purchaseRate)]));
  return lines.map((l) => {
    const rate = price.get(l.itemId) ?? l.rate;
    return { ...l, rate, discountPct: "0", amount: lineAmount(l.quantity, rate) };
  });
}

/** Next QT/26-27/0001 or PO/26-27/0001 number. A lock per business and kind makes two saves at once take turns. */
async function nextNo(tx: Tx, kind: OrderKind, businessId: number, date: Date, branchPrefix: string | null): Promise<string> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(${businessId}::int, ${ORDER_KINDS[kind].lockKind}::int)`;
  const base = orderBase(orderPrefix(kind, branchPrefix), date);
  const rows = await tx.order.findMany({ where: { kind, orderNo: { startsWith: base } }, select: { orderNo: true } });
  return nextOrderNo(
    rows.map((r) => r.orderNo),
    base,
  );
}

async function orderSnapshot(tx: Tx, id: number): Promise<string | null> {
  const r = await tx.order.findUnique({ where: { id }, include: { lines: { include: { item: true } } } });
  return r ? snapshot(r, { items: itemsText(r.lines) }) : null;
}

export async function saveOrder(fd: FormData): Promise<ActionState> {
  const user = await requireUser();
  const id = idOf(fd);
  if (id !== null) await requireOwner();
  const kind = oneOf(fd, "kind", ["QUOTE", "PO"] as const, "QUOTE");
  const k = ORDER_KINDS[kind];
  return run(async (tx) => {
    const raw = await fixRates(tx, parseLines(fd), kind, user.role);
    const partyId = intId(fd, "partyId", true)!;
    const party = await tx.party.findUnique({ where: { id: partyId } });
    if (!party || party.type !== k.partyType) throw new InputError(kind === "QUOTE" ? "Choose a client" : "Choose a supplier");
    await assertOwned(tx, { item: raw.map((l) => l.itemId) });
    const branch = await branchFromForm(tx, fd);
    const date = dateOf(fd);
    const pos = str(fd, "placeOfSupply");
    const { lines, header } = await computeDocTax(tx, {
      lines: raw,
      party,
      side: k.side,
      placeOfSupply: pos && pos in GST_STATES ? pos : null,
      reverseCharge: fd.get("reverseCharge") === "on",
      lut: fd.get("lut") === "on",
      transport: user.business.type === "TRANSPORT",
      date,
      branchState: branch?.stateCode,
    });
    const valid = kind === "QUOTE" ? str(fd, "validUntil") : null;
    const validUntil = valid ? dateOf(fd, "validUntil") : null;
    if (validUntil && validUntil < date) throw new InputError("Valid until must be on or after the date");
    const terms = str(fd, "terms");
    if (terms && terms.length > 2000) throw new InputError("Terms are too long (2000 characters at most)");
    const data = {
      kind,
      date,
      validUntil,
      partyId,
      ...header,
      terms,
      note: str(fd, "note"),
      branchId: branch?.id ?? null,
    };
    const orderLines = lines.map((l) => ({
      itemId: l.itemId,
      quantity: l.quantity,
      rate: l.rate,
      discountPct: l.discountPct,
      amount: l.amount,
      hsn: l.hsn,
      gstRate: l.gstRate,
      cessRate: l.cessRate,
      cgst: l.cgst,
      sgst: l.sgst,
      igst: l.igst,
      cess: l.cess,
    }));
    if (id === null) {
      const orderNo = await nextNo(tx, kind, user.business.id, date, branch?.invoicePrefix ?? null);
      const row = await tx.order.create({ data: { ...data, orderNo, createdById: user.id, lines: { create: orderLines } } });
      await audit(tx, { userId: user.id, action: "CREATE", entity: k.entity, entityId: row.id, summary: `Added ${k.label.toLowerCase()} ${orderNo}`, after: await orderSnapshot(tx, row.id) });
      return row.id;
    }
    const old = await tx.order.findFirst({ where: { id, kind } });
    if (!old) throw new InputError(`${k.label} not found`);
    if (!isEditable(old.status)) throw new InputError(`A ${statusLabel(old.status).toLowerCase()} ${k.label.toLowerCase()} cannot be edited`);
    const before = await orderSnapshot(tx, id);
    await tx.order.update({ where: { id }, data: { ...data, lines: { deleteMany: {}, create: orderLines } } });
    await audit(tx, { userId: user.id, action: "UPDATE", entity: k.entity, entityId: id, summary: `Edited ${k.label.toLowerCase()} ${old.orderNo}`, before, after: await orderSnapshot(tx, id) });
    return id;
  });
}

/** Accept, reject, cancel or reopen an order (owners only). */
export async function setOrderStatus(id: number, status: OrderStatus): Promise<ActionState> {
  const user = await requireOwner();
  return run(async (tx) => {
    const old = await tx.order.findFirst({ where: { id } });
    if (!old) throw new InputError("Order not found");
    if (!canSetStatus(old.status, status)) throw new InputError(`A ${statusLabel(old.status).toLowerCase()} order cannot be marked ${statusLabel(status).toLowerCase()}`);
    const k = ORDER_KINDS[old.kind as OrderKind];
    await tx.order.update({ where: { id }, data: { status } });
    await audit(tx, {
      userId: user.id,
      action: "UPDATE",
      entity: k.entity,
      entityId: id,
      summary: `${k.label} ${old.orderNo}: ${statusLabel(old.status)} to ${statusLabel(status)}`,
    });
  });
}

/** Delete an order that never became a sale or purchase (owners only). */
export async function deleteOrder(id: number): Promise<ActionState> {
  const user = await requireOwner();
  return run(async (tx) => {
    const old = await tx.order.findFirst({ where: { id } });
    if (!old) throw new InputError("Order not found");
    if (old.status === "CONVERTED") throw new InputError("A converted order cannot be deleted: delete or cancel the sale or purchase it became instead");
    const k = ORDER_KINDS[old.kind as OrderKind];
    const before = await orderSnapshot(tx, id);
    await tx.order.delete({ where: { id } });
    await audit(tx, { userId: user.id, action: "DELETE", entity: k.entity, entityId: id, summary: `Deleted ${k.label.toLowerCase()} ${old.orderNo}`, before });
  });
}

/**
 * Turns a quotation into a sale, or a purchase order into a purchase, dated today. The order is claimed first (marked
 * converted), so a double click cannot make two entries; the entry is then saved through the normal sale or purchase
 * action, so it gets the same checks, tax, invoice number and stock and balance effects as one typed by hand. If that
 * fails the order goes back to its old status. Staff may convert quotations; purchase orders need an owner.
 */
export async function convertOrder(id: number): Promise<ActionState> {
  const user = await requireUser();
  const order = await db.order.findFirst({ where: { id }, include: { party: true, lines: { orderBy: { id: "asc" } } } });
  if (!order) return { ok: false, error: "Order not found" };
  const kind = order.kind as OrderKind;
  const k = ORDER_KINDS[kind];
  if (kind === "PO" && !isOwner(user)) return { ok: false, error: "Only the owner can turn a purchase order into a purchase" };
  if (!canConvert(order.status)) return { ok: false, error: `A ${statusLabel(order.status).toLowerCase()} ${k.label.toLowerCase()} cannot be converted` };

  // claim the order: only one conversion can move it out of open or accepted
  const claim = await db.order.updateMany({ where: { id, status: { in: ["OPEN", "ACCEPTED"] } }, data: { status: "CONVERTED" } });
  if (claim.count !== 1) return { ok: false, error: "This order was just converted" };

  const fd = new FormData();
  for (const [key, value] of conversionFields(
    {
      kind,
      orderNo: order.orderNo,
      partyId: order.partyId,
      partyGstType: order.party.gstType,
      placeOfSupply: order.placeOfSupply,
      branchId: order.branchId,
      note: order.note,
      taxable: order.taxable,
      cgst: order.cgst,
      sgst: order.sgst,
      igst: order.igst,
      cess: order.cess,
      roundOff: order.roundOff,
      amount: order.amount,
      lines: order.lines,
    },
    toISODate(todayDate()),
  ))
    fd.append(key, value);

  const res = kind === "QUOTE" ? await saveOutgoing(fd) : await saveIncoming(fd);
  if (!res.ok || !res.id) {
    await db.order.update({ where: { id }, data: { status: order.status } });
    return { ok: false, error: res.error ?? "Could not convert the order" };
  }
  const entryId = res.id;
  return run(async (tx) => {
    await tx.order.update({ where: { id }, data: kind === "QUOTE" ? { convertedOutgoingId: entryId } : { convertedIncomingId: entryId } });
    await audit(tx, {
      userId: user.id,
      action: "UPDATE",
      entity: k.entity,
      entityId: id,
      summary: `Converted ${k.label.toLowerCase()} ${order.orderNo} into a ${kind === "QUOTE" ? "sale" : "purchase"}`,
    });
    return entryId;
  });
}
