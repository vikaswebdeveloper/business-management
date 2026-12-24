"use server";

import { requireOwner } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { InputError, assertOwned, dateOf, intId, parseLines, run, str } from "@/lib/action-helpers";
import type { ActionState } from "@/lib/action-types";
import { branchFromForm } from "@/lib/branches-server";
import { nextChallanNo } from "@/lib/job-work-server";
import { onlyJobWork, receiptError, type JwReceipt } from "@/lib/job-work";

// Job work: goods sent to a job worker on a delivery challan and received back. No sale, no tax, no party balance,
// no stock movement (the goods stay the business's own). See src/lib/job-work.ts.

/** Sends goods to a job worker (new or edited challan). The rate is the value of the goods per unit, for ITC-04. */
export async function saveJobWorkChallan(fd: FormData): Promise<ActionState> {
  const user = await requireOwner();
  const id = intId(fd, "id");
  return run(async (tx) => {
    const date = dateOf(fd);
    const partyId = intId(fd, "partyId", true)!;
    const lines = parseLines(fd);
    await assertOwned(tx, { party: [partyId], item: lines.map((l) => l.itemId) });
    const branch = await branchFromForm(tx, fd);
    const items = await tx.item.findMany({ where: { id: { in: lines.map((l) => l.itemId) } }, select: { id: true, hsn: true, gstRate: true, isService: true, name: true } });
    const byId = new Map(items.map((i) => [i.id, i]));
    if (lines.some((l) => byId.get(l.itemId)?.isService)) throw new InputError("Services cannot be sent to a job worker: pick goods");
    const lineData = lines.map((l) => ({ itemId: l.itemId, quantity: l.quantity, rate: l.rate, amount: l.amount, hsn: byId.get(l.itemId)?.hsn ?? null, gstRate: byId.get(l.itemId)?.gstRate ?? "0" }));
    const note = str(fd, "note");
    if (id === null) {
      const challanNo = str(fd, "challanNo") ?? (await nextChallanNo(tx, user.business.id, date));
      const row = await tx.outgoing.create({
        data: { date, partyId, challanNo, note, jobWork: true, amount: "0", taxable: "0", branchId: branch?.id ?? null, createdById: user.id, lines: { create: lineData } },
      });
      await audit(tx, { userId: user.id, action: "CREATE", entity: "outgoing", entityId: row.id, summary: `Job work challan ${challanNo}: goods sent to job worker` });
      return row.id;
    }
    const old = await tx.outgoing.findFirst({ where: { id, ...onlyJobWork } });
    if (!old) throw new InputError("Challan not found");
    if (await tx.incoming.count({ where: { jobWorkOutgoingId: id } })) throw new InputError("Goods have already come back against this challan, so it cannot change");
    await tx.outgoingLine.deleteMany({ where: { outgoingId: id } });
    await tx.outgoing.update({ where: { id }, data: { date, partyId, challanNo: str(fd, "challanNo") ?? old.challanNo, note, branchId: branch?.id ?? null, lines: { create: lineData } } });
    await audit(tx, { userId: user.id, action: "UPDATE", entity: "outgoing", entityId: id, summary: `Edited job work challan ${old.challanNo ?? `#${id}`}` });
  });
}

/** Deletes a job work challan that has nothing received back yet. */
export async function deleteJobWorkChallan(id: number): Promise<ActionState> {
  const user = await requireOwner();
  return run(async (tx) => {
    const old = await tx.outgoing.findFirst({ where: { id, ...onlyJobWork } });
    if (!old) throw new InputError("Challan not found");
    if (await tx.incoming.count({ where: { jobWorkOutgoingId: id } })) throw new InputError("Goods have already come back against this challan: delete those receipts first");
    await tx.outgoing.deleteMany({ where: { id, ...onlyJobWork } });
    await audit(tx, { userId: user.id, action: "DELETE", entity: "outgoing", entityId: id, summary: `Deleted job work challan ${old.challanNo ?? `#${id}`}` });
  });
}

/**
 * Goods received back from a job worker against a challan. Quantities come as qty_<itemId>; no more can come back
 * than is still with the job worker.
 */
export async function saveJobWorkReceipt(fd: FormData): Promise<ActionState> {
  const user = await requireOwner();
  return run(async (tx) => {
    const challanId = intId(fd, "challanId", true)!;
    const date = dateOf(fd);
    const challan = await tx.outgoing.findFirst({ where: { id: challanId, ...onlyJobWork }, include: { lines: { include: { item: { select: { name: true } } } } } });
    if (!challan) throw new InputError("Challan not found");
    if (date.getTime() < challan.date.getTime()) throw new InputError("Goods cannot come back before the challan date");
    const lines: { itemId: number; quantity: number }[] = [];
    for (const l of challan.lines) {
      const raw = str(fd, `qty_${l.itemId}`);
      if (!raw) continue;
      const q = Number(raw);
      if (!Number.isFinite(q) || q < 0) throw new InputError(`Quantity of ${l.item.name} must be a positive number`);
      if (q > 0) lines.push({ itemId: l.itemId, quantity: q });
    }
    const prev = await tx.incoming.findMany({ where: { jobWorkOutgoingId: challanId }, include: { lines: { select: { itemId: true, quantity: true } } } });
    const receipts: JwReceipt[] = prev.map((p) => ({ id: p.id, date: p.date, refNo: p.billNo ?? "", challanId, lines: p.lines.map((x) => ({ itemId: x.itemId, quantity: Number(String(x.quantity)) })) }));
    const err = receiptError(
      { id: challanId, lines: challan.lines.map((l) => ({ itemId: l.itemId, itemName: l.item.name, hsn: l.hsn, uqc: "", quantity: Number(String(l.quantity)), rate: Number(String(l.rate)), amount: Number(String(l.amount)), gstRate: 0 })) },
      receipts,
      lines,
    );
    if (err) throw new InputError(err);
    const refNo = str(fd, "refNo");
    const row = await tx.incoming.create({
      data: {
        date,
        partyId: challan.partyId,
        billNo: refNo,
        note: str(fd, "note"),
        jobWorkOutgoingId: challanId,
        amount: "0",
        taxable: "0",
        itcEligible: false,
        branchId: challan.branchId,
        createdById: user.id,
        lines: { create: lines.map((l) => ({ itemId: l.itemId, quantity: String(l.quantity), rate: "0", amount: "0" })) },
      },
    });
    await audit(tx, { userId: user.id, action: "CREATE", entity: "incoming", entityId: row.id, summary: `Goods received back from job worker against challan ${challan.challanNo ?? `#${challanId}`}` });
    return row.id;
  });
}

/** Deletes a receipt of goods back from a job worker. */
export async function deleteJobWorkReceipt(id: number): Promise<ActionState> {
  const user = await requireOwner();
  return run(async (tx) => {
    const old = await tx.incoming.findFirst({ where: { id, jobWorkOutgoingId: { not: null } } });
    if (!old) throw new InputError("Receipt not found");
    await tx.incoming.deleteMany({ where: { id, jobWorkOutgoingId: { not: null } } });
    await audit(tx, { userId: user.id, action: "DELETE", entity: "incoming", entityId: id, summary: `Deleted goods received back from job worker (${old.billNo ?? `#${id}`})` });
  });
}
