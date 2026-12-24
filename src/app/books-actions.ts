"use server";

import { requireOwner } from "@/lib/auth";
import { audit, snapshot } from "@/lib/audit";
import type { ActionState } from "@/lib/action-types";
import { InputError, dateOf, decimal, intId, oneOf, run, str } from "@/lib/action-helpers";
import { GROUP_VALUES, groupLabel } from "@/lib/books-math";

// Ledger accounts and journal vouchers. Owners only: staff never see the books.

const idOf = (fd: FormData): number | null => {
  const v = fd.get("id");
  const n = typeof v === "string" ? Number.parseInt(v, 10) : NaN;
  return Number.isFinite(n) ? n : null;
};

export async function saveLedgerAccount(fd: FormData): Promise<ActionState> {
  const user = await requireOwner();
  const id = idOf(fd);
  return run(async (tx) => {
    const name = str(fd, "name", true);
    if (name.length > 80) throw new InputError("Name is too long");
    const group = oneOf(fd, "group", GROUP_VALUES, "INDIRECT_EXPENSE");
    const opening = Number(decimal(fd, "openingBalance"));
    const side = oneOf(fd, "openingSide", ["DR", "CR"] as const, "DR");
    const rate = Number(decimal(fd, "depreciationRate"));
    if (rate > 100) throw new InputError("Depreciation rate must be 100% or less");
    const data = {
      name,
      group,
      openingBalance: String(side === "CR" ? -opening : opening),
      depreciationRate: String(group === "FIXED_ASSET" ? rate : 0),
    };
    if (id === null) {
      const row = await tx.ledgerAccount.create({ data });
      await audit(tx, { userId: user.id, action: "CREATE", entity: "ledgerAccount", entityId: row.id, summary: `Added account ${name} (${groupLabel(group)})`, after: snapshot(row) });
      return row.id;
    }
    const old = await tx.ledgerAccount.findFirst({ where: { id } });
    if (!old) throw new InputError("Account not found");
    const row = await tx.ledgerAccount.update({ where: { id }, data });
    await audit(tx, { userId: user.id, action: "UPDATE", entity: "ledgerAccount", entityId: id, summary: `Edited account ${name}`, before: snapshot(old), after: snapshot(row) });
  });
}

export async function toggleLedgerAccount(id: number): Promise<ActionState> {
  const user = await requireOwner();
  return run(async (tx) => {
    const old = await tx.ledgerAccount.findFirst({ where: { id } });
    if (!old) throw new InputError("Account not found");
    await tx.ledgerAccount.update({ where: { id }, data: { active: !old.active } });
    await audit(tx, {
      userId: user.id,
      action: old.active ? "DEACTIVATE" : "ACTIVATE",
      entity: "ledgerAccount",
      entityId: id,
      summary: `${old.active ? "Deactivated" : "Activated"} account ${old.name}`,
    });
  });
}

export async function deleteLedgerAccount(id: number): Promise<ActionState> {
  const user = await requireOwner();
  return run(async (tx) => {
    const old = await tx.ledgerAccount.findFirst({ where: { id } });
    if (!old) throw new InputError("Account not found");
    const used = await tx.journal.count({ where: { OR: [{ debitAccountId: id }, { creditAccountId: id }] } });
    if (used) throw new InputError("This account has vouchers. Delete them first, or deactivate the account instead.");
    await tx.ledgerAccount.delete({ where: { id } });
    await audit(tx, { userId: user.id, action: "DELETE", entity: "ledgerAccount", entityId: id, summary: `Deleted account ${old.name}`, before: snapshot(old) });
  });
}

export async function saveJournal(fd: FormData): Promise<ActionState> {
  const user = await requireOwner();
  const id = idOf(fd);
  return run(async (tx) => {
    const debitAccountId = intId(fd, "debitAccountId", true)!;
    const creditAccountId = intId(fd, "creditAccountId", true)!;
    if (debitAccountId === creditAccountId) throw new InputError("Debit and credit accounts must be different");
    // both accounts must belong to this business (the scoped client only finds this business's rows)
    const accounts = await tx.ledgerAccount.findMany({ where: { id: { in: [debitAccountId, creditAccountId] } }, select: { id: true, name: true } });
    if (accounts.length !== 2) throw new InputError("The selected account is not valid");
    const name = (x: number) => accounts.find((a) => a.id === x)?.name ?? "";
    const data = {
      date: dateOf(fd),
      debitAccountId,
      creditAccountId,
      amount: decimal(fd, "amount", true),
      note: str(fd, "note"),
    };
    const summary = `${name(debitAccountId)} Dr / ${name(creditAccountId)} Cr, ${data.amount}`;
    if (id === null) {
      const row = await tx.journal.create({ data: { ...data, createdById: user.id } });
      await audit(tx, { userId: user.id, action: "CREATE", entity: "journal", entityId: row.id, summary: `Added journal: ${summary}`, after: snapshot(row) });
      return row.id;
    }
    const old = await tx.journal.findFirst({ where: { id } });
    if (!old) throw new InputError("Voucher not found");
    const row = await tx.journal.update({ where: { id }, data });
    await audit(tx, { userId: user.id, action: "UPDATE", entity: "journal", entityId: id, summary: `Edited journal: ${summary}`, before: snapshot(old), after: snapshot(row) });
  });
}

export async function deleteJournal(id: number): Promise<ActionState> {
  const user = await requireOwner();
  return run(async (tx) => {
    const old = await tx.journal.findFirst({ where: { id } });
    if (!old) throw new InputError("Voucher not found");
    await tx.journal.delete({ where: { id } });
    await audit(tx, { userId: user.id, action: "DELETE", entity: "journal", entityId: id, summary: "Deleted journal voucher", before: snapshot(old) });
  });
}
