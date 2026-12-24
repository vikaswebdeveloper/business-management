"use server";

import { requireOwner } from "@/lib/auth";
import { audit, snapshot } from "@/lib/audit";
import { InputError, intId, run, str } from "@/lib/action-helpers";
import type { ActionState } from "@/lib/action-types";
import { parseISODate } from "@/lib/dates";
import { checkBranch } from "@/lib/branches";
import { rateError } from "@/lib/item-rates";

/** Adds or edits an extra GSTIN (branch) of the business. Owner only. */
export async function saveBranch(fd: FormData): Promise<ActionState> {
  const user = await requireOwner();
  const id = intId(fd, "id");
  return run(async (tx) => {
    const settings = await tx.setting.findMany({ where: { key: { in: ["gstin", "invoicePrefix"] } } });
    const m = new Map(settings.map((s) => [s.key, s.value]));
    const branches = await tx.branch.findMany({ select: { id: true, gstin: true, invoicePrefix: true } });
    const r = checkBranch(
      { name: str(fd, "name"), gstin: str(fd, "gstin"), address: str(fd, "address"), city: str(fd, "city"), pincode: str(fd, "pincode"), invoicePrefix: str(fd, "invoicePrefix") },
      { mainGstin: m.get("gstin") ?? "", mainPrefix: m.get("invoicePrefix") || "INV", branches, id },
    );
    if (!r.ok) throw new InputError(r.error);
    if (!(m.get("gstin") ?? "").trim()) throw new InputError("Add the main GSTIN in Settings, Business first");
    if (id === null) {
      const row = await tx.branch.create({ data: r.value });
      await audit(tx, { userId: user.id, action: "CREATE", entity: "branch", entityId: row.id, summary: `Added GSTIN ${row.gstin} (${row.name})`, after: snapshot(row) });
      return row.id;
    }
    const old = await tx.branch.findFirst({ where: { id } });
    if (!old) throw new InputError("GSTIN not found");
    // the GSTIN of a branch with entries cannot change: those entries were reported under the old one
    if (old.gstin !== r.value.gstin) {
      const used = (await tx.outgoing.count({ where: { branchId: id } })) + (await tx.incoming.count({ where: { branchId: id } })) + (await tx.returnDoc.count({ where: { branchId: id } }));
      if (used) throw new InputError("Entries are already saved under this GSTIN, so it cannot change. Add the new GSTIN separately.");
    }
    const row = await tx.branch.update({ where: { id }, data: r.value });
    await audit(tx, { userId: user.id, action: "UPDATE", entity: "branch", entityId: id, summary: `Edited GSTIN ${row.gstin} (${row.name})`, before: snapshot(old), after: snapshot(row) });
  });
}

/** Stops or restarts using an extra GSTIN. Old entries keep it. */
export async function setBranchActive(id: number, active: boolean): Promise<ActionState> {
  const user = await requireOwner();
  return run(async (tx) => {
    const old = await tx.branch.findFirst({ where: { id } });
    if (!old) throw new InputError("GSTIN not found");
    await tx.branch.update({ where: { id }, data: { active } });
    await audit(tx, { userId: user.id, action: active ? "ACTIVATE" : "DEACTIVATE", entity: "branch", entityId: id, summary: `${active ? "Restarted" : "Stopped"} GSTIN ${old.gstin} (${old.name})` });
  });
}

/** Adds (or replaces) the GST rate of an item from a date. Owner only. */
export async function saveItemRate(fd: FormData): Promise<ActionState> {
  const user = await requireOwner();
  return run(async (tx) => {
    const itemId = intId(fd, "itemId", true)!;
    const item = await tx.item.findFirst({ where: { id: itemId }, select: { id: true, name: true } });
    if (!item) throw new InputError("Item not found");
    const fromDate = parseISODate(str(fd, "fromDate"));
    const numOf = (k: string) => {
      const t = str(fd, k);
      return t === null ? 0 : Number(t);
    };
    const value = { gstRate: numOf("gstRate"), cessRate: numOf("cessRate"), cessPerUnit: numOf("cessPerUnit"), fromDate };
    const err = rateError(value);
    if (err) throw new InputError(err);
    await tx.itemRate.deleteMany({ where: { itemId, fromDate: fromDate! } });
    const row = await tx.itemRate.create({ data: { itemId, fromDate: fromDate!, gstRate: String(value.gstRate), cessRate: String(value.cessRate), cessPerUnit: String(value.cessPerUnit) } });
    await audit(tx, { userId: user.id, action: "CREATE", entity: "item", entityId: itemId, summary: `GST rate of ${item.name} from ${str(fd, "fromDate")}: ${value.gstRate}%` });
    return row.id;
  });
}

/** Removes a dated GST rate of an item. Owner only. */
export async function deleteItemRate(id: number): Promise<ActionState> {
  const user = await requireOwner();
  return run(async (tx) => {
    const row = await tx.itemRate.findFirst({ where: { id }, include: { item: { select: { name: true } } } });
    if (!row) throw new InputError("Rate not found");
    await tx.itemRate.deleteMany({ where: { id } });
    await audit(tx, { userId: user.id, action: "DELETE", entity: "item", entityId: row.itemId, summary: `Removed the GST rate of ${row.item.name} from ${row.fromDate.toISOString().slice(0, 10)}` });
  });
}
