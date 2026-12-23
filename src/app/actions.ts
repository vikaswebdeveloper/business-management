"use server";

import { isOwner, requireOwner, requireUser } from "@/lib/auth";
import { audit, itemsText, snapshot } from "@/lib/audit";
import { passwordProblem } from "@/lib/password-policy";
import { EMAIL_RE, emailName, emailTaken, normaliseEmail } from "@/lib/login-email";
import { hashPassword } from "@/lib/password";
import type { ActionState } from "@/lib/action-types";
import {
  InputError,
  assertOwned,
  dateOf,
  decimal,
  intId,
  linesTotal,
  oneOf,
  parseLines,
  run,
  str,
  type LineInput,
  type Tx,
} from "@/lib/action-helpers";
import { lineAmount } from "@/lib/money";
import { BUSINESS_KEYS, OPTION_KIND_VALUES, SETUP_HIDDEN } from "@/lib/constants";

const idOf = (fd: FormData): number | null => {
  const v = fd.get("id");
  const n = typeof v === "string" ? Number.parseInt(v, 10) : NaN;
  return Number.isFinite(n) ? n : null;
};

/** Product prices are fixed: staff entries always use the current price list. The owner may correct a rate. */
async function fixRates(tx: Tx, lines: LineInput[], kind: "sell" | "buy", role: string): Promise<LineInput[]> {
  if (isOwner({ role })) return lines;
  const items = await tx.item.findMany({ where: { id: { in: lines.map((l) => l.itemId) } } });
  const price = new Map(items.map((i) => [i.id, String(kind === "sell" ? i.defaultRate : i.purchaseRate)]));
  return lines.map((l) => {
    const rate = price.get(l.itemId) ?? l.rate;
    return { ...l, rate, amount: lineAmount(l.quantity, rate) };
  });
}

function plural(n: number, w: string) {
  return `${n} ${w}${n === 1 ? "" : "s"}`;
}

// ---------------------------------------------------------------- documents

type DocKind = "incoming" | "outgoing" | "returnDoc";

async function docSnapshot(tx: Tx, kind: DocKind, id: number): Promise<string | null> {
  if (kind === "incoming") {
    const r = await tx.incoming.findUnique({ where: { id }, include: { lines: { include: { item: true } } } });
    return r ? snapshot(r, { items: itemsText(r.lines) }) : null;
  }
  if (kind === "outgoing") {
    const r = await tx.outgoing.findUnique({ where: { id }, include: { lines: { include: { item: true } } } });
    return r ? snapshot(r, { items: itemsText(r.lines) }) : null;
  }
  const r = await tx.returnDoc.findUnique({ where: { id }, include: { lines: { include: { item: true } } } });
  return r ? snapshot(r, { items: itemsText(r.lines) }) : null;
}

export async function saveIncoming(fd: FormData): Promise<ActionState> {
  const user = await requireUser();
  const id = idOf(fd);
  if (id !== null) await requireOwner();
  return run(async (tx) => {
    const lines = await fixRates(tx, parseLines(fd), "buy", user.role);
    const data = {
      date: dateOf(fd),
      partyId: intId(fd, "partyId", true)!,
      typeId: intId(fd, "typeId"),
      truckNo: str(fd, "truckNo")?.toUpperCase() ?? null,
      driverName: str(fd, "driverName"),
      fromPlace: str(fd, "fromPlace"),
      toPlace: str(fd, "toPlace"),
      freight: decimal(fd, "freight"),
      billNo: str(fd, "billNo"),
      note: str(fd, "note"),
      amount: linesTotal(lines),
    };
    const party = await tx.party.findUnique({ where: { id: data.partyId } });
    if (!party || party.type !== "SUPPLIER") throw new InputError("Choose a supplier");
    await assertOwned(tx, { option: [data.typeId], item: lines.map((l) => l.itemId) });
    if (id === null) {
      const row = await tx.incoming.create({ data: { ...data, createdById: user.id, lines: { create: lines } } });
      await audit(tx, {
        userId: user.id,
        action: "CREATE",
        entity: "incoming",
        entityId: row.id,
        summary: `Added purchase entry (${plural(lines.length, "item")})`,
        after: await docSnapshot(tx, "incoming", row.id),
      });
    } else {
      const before = await docSnapshot(tx, "incoming", id);
      if (!before) throw new InputError("Entry not found");
      await tx.incoming.update({ where: { id }, data: { ...data, lines: { deleteMany: {}, create: lines } } });
      await audit(tx, {
        userId: user.id,
        action: "UPDATE",
        entity: "incoming",
        entityId: id,
        summary: "Edited purchase entry",
        before,
        after: await docSnapshot(tx, "incoming", id),
      });
    }
  });
}

export async function saveOutgoing(fd: FormData): Promise<ActionState> {
  const user = await requireUser();
  const id = idOf(fd);
  if (id !== null) await requireOwner();
  return run(async (tx) => {
    const lines = await fixRates(tx, parseLines(fd), "sell", user.role);
    const data = {
      date: dateOf(fd),
      partyId: intId(fd, "partyId", true)!,
      typeId: intId(fd, "typeId"),
      truckNo: str(fd, "truckNo")?.toUpperCase() ?? null,
      driverName: str(fd, "driverName"),
      fromPlace: str(fd, "fromPlace"),
      toPlace: str(fd, "toPlace"),
      challanNo: str(fd, "challanNo"),
      status: oneOf(fd, "status", ["DELIVERED", "PENDING"] as const, "DELIVERED"),
      note: str(fd, "note"),
      amount: linesTotal(lines),
    };
    const party = await tx.party.findUnique({ where: { id: data.partyId } });
    if (!party || party.type !== "CLIENT") throw new InputError("Choose a client");
    await assertOwned(tx, { option: [data.typeId], item: lines.map((l) => l.itemId) });
    if (id === null) {
      const row = await tx.outgoing.create({ data: { ...data, createdById: user.id, lines: { create: lines } } });
      await audit(tx, {
        userId: user.id,
        action: "CREATE",
        entity: "outgoing",
        entityId: row.id,
        summary: `Added delivery (${plural(lines.length, "item")})`,
        after: await docSnapshot(tx, "outgoing", row.id),
      });
    } else {
      const before = await docSnapshot(tx, "outgoing", id);
      if (!before) throw new InputError("Entry not found");
      await tx.outgoing.update({ where: { id }, data: { ...data, lines: { deleteMany: {}, create: lines } } });
      await audit(tx, {
        userId: user.id,
        action: "UPDATE",
        entity: "outgoing",
        entityId: id,
        summary: "Edited delivery",
        before,
        after: await docSnapshot(tx, "outgoing", id),
      });
    }
  });
}

export async function saveReturn(fd: FormData): Promise<ActionState> {
  const user = await requireUser();
  const id = idOf(fd);
  if (id !== null) await requireOwner();
  return run(async (tx) => {
    const direction = oneOf(fd, "direction", ["FROM_CLIENT", "TO_SUPPLIER"] as const, "FROM_CLIENT");
    const lines: LineInput[] = await fixRates(tx, parseLines(fd), direction === "FROM_CLIENT" ? "sell" : "buy", user.role);
    const data = {
      date: dateOf(fd),
      direction,
      partyId: intId(fd, "partyId", true)!,
      reference: str(fd, "reference"),
      reason: str(fd, "reason"),
      note: str(fd, "note"),
      amount: linesTotal(lines),
    };
    const party = await tx.party.findUnique({ where: { id: data.partyId } });
    if (direction === "FROM_CLIENT" && party?.type !== "CLIENT") throw new InputError("Choose a client");
    if (direction === "TO_SUPPLIER" && party?.type !== "SUPPLIER") throw new InputError("Choose a supplier");
    await assertOwned(tx, { item: lines.map((l) => l.itemId) });
    if (id === null) {
      const row = await tx.returnDoc.create({ data: { ...data, createdById: user.id, lines: { create: lines } } });
      await audit(tx, {
        userId: user.id,
        action: "CREATE",
        entity: "returnDoc",
        entityId: row.id,
        summary: `Added return (${plural(lines.length, "item")})`,
        after: await docSnapshot(tx, "returnDoc", row.id),
      });
    } else {
      const before = await docSnapshot(tx, "returnDoc", id);
      if (!before) throw new InputError("Entry not found");
      await tx.returnDoc.update({ where: { id }, data: { ...data, lines: { deleteMany: {}, create: lines } } });
      await audit(tx, {
        userId: user.id,
        action: "UPDATE",
        entity: "returnDoc",
        entityId: id,
        summary: "Edited return",
        before,
        after: await docSnapshot(tx, "returnDoc", id),
      });
    }
  });
}

// ---------------------------------------------------------------- payments

export async function savePayment(fd: FormData): Promise<ActionState> {
  const user = await requireUser();
  const id = idOf(fd);
  if (id !== null) await requireOwner();
  return run(async (tx) => {
    const chequeNo = str(fd, "chequeNo");
    const chequeDateRaw = str(fd, "chequeDate");
    const data = {
      date: dateOf(fd),
      direction: oneOf(fd, "direction", ["IN", "OUT"] as const, "IN"),
      partyId: intId(fd, "partyId", true)!,
      amount: decimal(fd, "amount", true),
      modeId: intId(fd, "modeId"),
      termId: intId(fd, "termId"),
      reference: str(fd, "reference"),
      note: str(fd, "note"),
      chequeNo,
      chequeDate: chequeNo && chequeDateRaw ? dateOf(fd, "chequeDate") : null,
      bankName: chequeNo ? str(fd, "bankName") : null,
    };
    const party = await tx.party.findUnique({ where: { id: data.partyId } });
    if (!party) throw new InputError("Choose a party");
    if (data.direction === "IN" && party.type !== "CLIENT") throw new InputError("Choose a client");
    if (data.direction === "OUT" && party.type !== "SUPPLIER") throw new InputError("Choose a supplier");
    await assertOwned(tx, { option: [data.modeId, data.termId] });
    if (id === null) {
      const row = await tx.payment.create({
        data: { ...data, chequeStatus: chequeNo ? "PENDING" : "", createdById: user.id },
      });
      await audit(tx, {
        userId: user.id,
        action: "CREATE",
        entity: "payment",
        entityId: row.id,
        summary: data.direction === "IN" ? "Added payment received" : "Added payment made",
        after: snapshot(row),
      });
    } else {
      const old = await tx.payment.findUnique({ where: { id } });
      if (!old) throw new InputError("Entry not found");
      const chequeStatus = chequeNo ? old.chequeStatus || "PENDING" : "";
      const row = await tx.payment.update({ where: { id }, data: { ...data, chequeStatus } });
      await audit(tx, {
        userId: user.id,
        action: "UPDATE",
        entity: "payment",
        entityId: id,
        summary: "Edited payment",
        before: snapshot(old),
        after: snapshot(row),
      });
    }
  });
}

export async function setChequeStatus(id: number, status: "PENDING" | "CLEARED" | "BOUNCED"): Promise<ActionState> {
  const user = await requireOwner();
  return run(async (tx) => {
    if (!["PENDING", "CLEARED", "BOUNCED"].includes(status)) throw new InputError("Invalid status");
    const old = await tx.payment.findUnique({ where: { id }, include: { party: true } });
    if (!old || !old.chequeNo) throw new InputError("This payment is not a cheque");
    const row = await tx.payment.update({ where: { id }, data: { chequeStatus: status } });
    const word = status === "CLEARED" ? "cleared" : status === "BOUNCED" ? "bounced" : "set back to not cleared";
    await audit(tx, {
      userId: user.id,
      action: "UPDATE",
      entity: "payment",
      entityId: id,
      summary: `Cheque ${old.chequeNo} from ${old.party.name} ${word}`,
      before: snapshot(old),
      after: snapshot(row),
    });
  });
}

// ---------------------------------------------------------------- expenses, staff payments

export async function saveExpense(fd: FormData): Promise<ActionState> {
  const user = await requireUser();
  const id = idOf(fd);
  if (id !== null) await requireOwner();
  return run(async (tx) => {
    const data = {
      date: dateOf(fd),
      categoryId: intId(fd, "categoryId", true)!,
      amount: decimal(fd, "amount", true),
      modeId: intId(fd, "modeId"),
      paidTo: str(fd, "paidTo"),
      note: str(fd, "note"),
    };
    await assertOwned(tx, { option: [data.categoryId, data.modeId] });
    if (id === null) {
      const row = await tx.expense.create({ data: { ...data, createdById: user.id } });
      await audit(tx, { userId: user.id, action: "CREATE", entity: "expense", entityId: row.id, summary: "Added expense", after: snapshot(row) });
    } else {
      const old = await tx.expense.findUnique({ where: { id } });
      if (!old) throw new InputError("Entry not found");
      const row = await tx.expense.update({ where: { id }, data });
      await audit(tx, { userId: user.id, action: "UPDATE", entity: "expense", entityId: id, summary: "Edited expense", before: snapshot(old), after: snapshot(row) });
    }
  });
}

export async function saveStaffPayment(fd: FormData): Promise<ActionState> {
  const user = await requireOwner();
  const id = idOf(fd);
  return run(async (tx) => {
    const data = {
      date: dateOf(fd),
      staffId: intId(fd, "staffId", true)!,
      kind: oneOf(fd, "kind", ["SALARY", "WAGE", "ADVANCE", "BONUS"] as const, "SALARY"),
      amount: decimal(fd, "amount", true),
      modeId: intId(fd, "modeId"),
      note: str(fd, "note"),
    };
    await assertOwned(tx, { staff: [data.staffId], option: [data.modeId] });
    if (id === null) {
      const row = await tx.staffPayment.create({ data: { ...data, createdById: user.id } });
      await audit(tx, { userId: user.id, action: "CREATE", entity: "staffPayment", entityId: row.id, summary: "Added staff payment", after: snapshot(row) });
    } else {
      const old = await tx.staffPayment.findUnique({ where: { id } });
      if (!old) throw new InputError("Entry not found");
      const row = await tx.staffPayment.update({ where: { id }, data });
      await audit(tx, { userId: user.id, action: "UPDATE", entity: "staffPayment", entityId: id, summary: "Edited staff payment", before: snapshot(old), after: snapshot(row) });
    }
  });
}

export async function saveAdjustment(fd: FormData): Promise<ActionState> {
  const user = await requireUser();
  const id = idOf(fd);
  if (id !== null) await requireOwner();
  return run(async (tx) => {
    const reason = oneOf(fd, "reason", ["DAMAGE", "SHORTAGE", "EXCESS", "CORRECTION"] as const, "CORRECTION");
    const qty = decimal(fd, "quantity", true);
    const effect = oneOf(fd, "effect", ["ADD", "REMOVE"] as const, "ADD");
    const removes = reason === "DAMAGE" || reason === "SHORTAGE" || (reason === "CORRECTION" && effect === "REMOVE");
    const data = {
      date: dateOf(fd),
      itemId: intId(fd, "itemId", true)!,
      reason,
      quantity: removes ? `-${qty}` : qty,
      note: str(fd, "note"),
    };
    await assertOwned(tx, { item: [data.itemId] });
    if (id === null) {
      const row = await tx.stockAdjustment.create({ data: { ...data, createdById: user.id } });
      await audit(tx, { userId: user.id, action: "CREATE", entity: "stockAdjustment", entityId: row.id, summary: "Added stock adjustment", after: snapshot(row) });
    } else {
      const old = await tx.stockAdjustment.findUnique({ where: { id } });
      if (!old) throw new InputError("Entry not found");
      const row = await tx.stockAdjustment.update({ where: { id }, data });
      await audit(tx, { userId: user.id, action: "UPDATE", entity: "stockAdjustment", entityId: id, summary: "Edited stock adjustment", before: snapshot(old), after: snapshot(row) });
    }
  });
}

// ---------------------------------------------------------------- masters (owner)

export async function saveStaff(fd: FormData): Promise<ActionState> {
  const user = await requireOwner();
  const id = idOf(fd);
  return run(async (tx) => {
    const data = {
      name: str(fd, "name", true),
      phone: str(fd, "phone"),
      role: str(fd, "role"),
      wageType: oneOf(fd, "wageType", ["MONTHLY", "DAILY"] as const, "MONTHLY"),
      wageAmount: decimal(fd, "wageAmount"),
      joinDate: fd.get("joinDate") ? dateOf(fd, "joinDate") : new Date(),
    };
    if (id === null) {
      const row = await tx.staff.create({ data });
      await audit(tx, { userId: user.id, action: "CREATE", entity: "staff", entityId: row.id, summary: `Added staff member ${row.name}`, after: snapshot(row) });
    } else {
      const old = await tx.staff.findUnique({ where: { id } });
      if (!old) throw new InputError("Staff member not found");
      const row = await tx.staff.update({ where: { id }, data });
      await audit(tx, { userId: user.id, action: "UPDATE", entity: "staff", entityId: id, summary: `Edited staff member ${row.name}`, before: snapshot(old), after: snapshot(row) });
    }
  });
}

export async function saveParty(fd: FormData): Promise<ActionState> {
  const user = await requireOwner();
  const id = idOf(fd);
  return run(async (tx) => {
    const creditDays = intId(fd, "creditDays") ?? 30;
    if (creditDays < 0 || creditDays > 365) throw new InputError("Credit days must be between 0 and 365");
    const opening = str(fd, "openingBalance");
    if (opening !== null && !Number.isFinite(Number(opening))) throw new InputError("Opening balance must be a number");
    const data = {
      type: oneOf(fd, "type", ["CLIENT", "SUPPLIER"] as const, "CLIENT"),
      name: str(fd, "name", true),
      phone: str(fd, "phone"),
      city: str(fd, "city"),
      state: str(fd, "state"),
      address: str(fd, "address"),
      openingBalance: opening ?? "0",
      creditDays,
    };
    if (id === null) {
      const row = await tx.party.create({ data });
      await audit(tx, { userId: user.id, action: "CREATE", entity: "party", entityId: row.id, summary: `Added ${data.type === "CLIENT" ? "client" : "supplier"} ${row.name}`, after: snapshot(row) });
    } else {
      const old = await tx.party.findUnique({ where: { id } });
      if (!old) throw new InputError("Party not found");
      const { type: _type, ...rest } = data;
      void _type;
      const row = await tx.party.update({ where: { id }, data: rest });
      await audit(tx, { userId: user.id, action: "UPDATE", entity: "party", entityId: id, summary: `Edited ${old.type === "CLIENT" ? "client" : "supplier"} ${row.name}`, before: snapshot(old), after: snapshot(row) });
    }
  });
}

export async function saveItem(fd: FormData): Promise<ActionState> {
  const user = await requireOwner();
  const id = idOf(fd);
  return run(async (tx) => {
    const data = {
      name: str(fd, "name", true),
      unit: str(fd, "unit") ?? "Pcs",
      defaultRate: decimal(fd, "defaultRate"),
      purchaseRate: decimal(fd, "purchaseRate"),
      lowStockLevel: decimal(fd, "lowStockLevel"),
    };
    if (id === null) {
      const row = await tx.item.create({ data });
      await audit(tx, { userId: user.id, action: "CREATE", entity: "item", entityId: row.id, summary: `Added item ${row.name}`, after: snapshot(row) });
    } else {
      const old = await tx.item.findUnique({ where: { id } });
      if (!old) throw new InputError("Item not found");
      const row = await tx.item.update({ where: { id }, data });
      await audit(tx, { userId: user.id, action: "UPDATE", entity: "item", entityId: id, summary: `Edited item ${row.name}`, before: snapshot(old), after: snapshot(row) });
    }
  });
}

export async function addOption(fd: FormData): Promise<ActionState> {
  const user = await requireOwner();
  return run(async (tx) => {
    const kind = str(fd, "kind", true);
    if (!OPTION_KIND_VALUES.includes(kind)) throw new InputError("Unknown list");
    const name = str(fd, "name", true);
    const max = await tx.option.aggregate({ where: { kind }, _max: { sortOrder: true } });
    const row = await tx.option.create({ data: { kind, name, sortOrder: (max._max.sortOrder ?? 0) + 1 } });
    await audit(tx, {
      userId: user.id,
      action: "CREATE",
      entity: "option",
      entityId: row.id,
      summary: `Added "${name}" to ${kind.toLowerCase().replaceAll("_", " ")}`,
      after: snapshot(row),
    });
  });
}

export async function deleteRecord(entity: string, id: number): Promise<ActionState> {
  const user = await requireOwner();
  return run(async (tx) => {
    const labels: Record<string, string> = {
      incoming: "purchase entry",
      outgoing: "delivery",
      payment: "payment",
      expense: "expense",
      staffPayment: "staff payment",
      returnDoc: "return",
      stockAdjustment: "stock adjustment",
    };
    if (!labels[entity]) throw new InputError("Cannot delete this");
    let before: string | null = null;
    switch (entity) {
      case "incoming":
        before = await docSnapshot(tx, "incoming", id);
        if (before) await tx.incoming.delete({ where: { id } });
        break;
      case "outgoing":
        before = await docSnapshot(tx, "outgoing", id);
        if (before) await tx.outgoing.delete({ where: { id } });
        break;
      case "returnDoc":
        before = await docSnapshot(tx, "returnDoc", id);
        if (before) await tx.returnDoc.delete({ where: { id } });
        break;
      case "payment": {
        const r = await tx.payment.findUnique({ where: { id } });
        before = snapshot(r);
        if (r) await tx.payment.delete({ where: { id } });
        break;
      }
      case "expense": {
        const r = await tx.expense.findUnique({ where: { id } });
        before = snapshot(r);
        if (r) await tx.expense.delete({ where: { id } });
        break;
      }
      case "staffPayment": {
        const r = await tx.staffPayment.findUnique({ where: { id } });
        before = snapshot(r);
        if (r) await tx.staffPayment.delete({ where: { id } });
        break;
      }
      case "stockAdjustment": {
        const r = await tx.stockAdjustment.findUnique({ where: { id } });
        before = snapshot(r);
        if (r) await tx.stockAdjustment.delete({ where: { id } });
        break;
      }
    }
    if (!before) throw new InputError("Entry not found");
    await audit(tx, { userId: user.id, action: "DELETE", entity, entityId: id, summary: `Deleted ${labels[entity]}`, before });
  });
}

export async function toggleActive(entity: string, id: number): Promise<ActionState> {
  const user = await requireOwner();
  return run(async (tx) => {
    let active: boolean;
    let name: string;
    let before: string | null;
    switch (entity) {
      case "option": {
        const r = await tx.option.findUnique({ where: { id } });
        if (!r) throw new InputError("Not found");
        before = snapshot(r);
        active = !r.active;
        name = r.name;
        await tx.option.update({ where: { id }, data: { active } });
        break;
      }
      case "item": {
        const r = await tx.item.findUnique({ where: { id } });
        if (!r) throw new InputError("Not found");
        before = snapshot(r);
        active = !r.active;
        name = r.name;
        await tx.item.update({ where: { id }, data: { active } });
        break;
      }
      case "party": {
        const r = await tx.party.findUnique({ where: { id } });
        if (!r) throw new InputError("Not found");
        before = snapshot(r);
        active = !r.active;
        name = r.name;
        await tx.party.update({ where: { id }, data: { active } });
        break;
      }
      case "staff": {
        const r = await tx.staff.findUnique({ where: { id } });
        if (!r) throw new InputError("Not found");
        before = snapshot(r);
        active = !r.active;
        name = r.name;
        await tx.staff.update({ where: { id }, data: { active } });
        break;
      }
      default:
        throw new InputError("Cannot change this");
    }
    await audit(tx, {
      userId: user.id,
      action: active ? "ACTIVATE" : "DEACTIVATE",
      entity,
      entityId: id,
      summary: `${active ? "Activated" : "Deactivated"} ${name}`,
      before,
      after: JSON.stringify({ active }),
    });
  });
}

// ---------------------------------------------------------------- users

export async function createUser(fd: FormData): Promise<ActionState> {
  const user = await requireOwner();
  return run(async (tx) => {
    const email = normaliseEmail(fd.get("email"));
    if (!EMAIL_RE.test(email)) throw new InputError("Enter a valid email address");
    const name = str(fd, "name", true);
    const password = str(fd, "password", true);
    const problem = passwordProblem(password, emailName(email));
    if (problem) throw new InputError(problem);
    const role = oneOf(fd, "role", ["OWNER", "STAFF"] as const, "STAFF");
    if (await emailTaken(tx, email)) throw new InputError("This email already has a login");
    // a login only ever opens the business it was created in
    const row = await tx.user.create({
      data: { username: email, email, emailVerifiedAt: new Date(), name, role, orgId: user.orgId, businessId: user.business.id, passwordHash: await hashPassword(password) },
    });
    await audit(tx, { userId: user.id, action: "CREATE", entity: "user", entityId: row.id, summary: `Added user ${name} (${email})`, after: snapshot({ ...row, passwordHash: undefined }) });
  });
}

export async function updateUser(fd: FormData): Promise<ActionState> {
  const me = await requireOwner();
  const id = idOf(fd);
  return run(async (tx) => {
    if (id === null) throw new InputError("User not found");
    const old = await tx.user.findUnique({ where: { id } });
    // only logins of the business you are working in can be changed from here
    if (!old || old.businessId !== me.business.id || (old.role !== "OWNER" && old.role !== "STAFF")) throw new InputError("User not found");
    const name = str(fd, "name", true);
    const role = oneOf(fd, "role", ["OWNER", "STAFF"] as const, "STAFF");
    const active = fd.get("active") === "on" || fd.get("active") === "true";
    const password = str(fd, "password");
    if (password !== null) {
      const problem = passwordProblem(password, emailName(old.username));
      if (problem) throw new InputError(problem);
    }
    if (id === me.id && role !== "OWNER") throw new InputError("You can't remove your own owner access");
    if (id === me.id && !active) throw new InputError("You can't deactivate yourself");
    const wasOwner = old.role === "OWNER" && old.active;
    const stillOwner = role === "OWNER" && active;
    if (wasOwner && !stillOwner) {
      const others = await tx.user.count({ where: { role: "OWNER", active: true, businessId: me.business.id, id: { not: id } } });
      if (others === 0) throw new InputError("There must always be at least one active owner");
    }
    const data: { name: string; role: string; active: boolean; passwordHash?: string } = { name, role, active };
    if (password) data.passwordHash = await hashPassword(password);
    const row = await tx.user.update({ where: { id }, data });
    if ((old.active && !active) || password) await tx.session.deleteMany({ where: { userId: id } });
    await audit(tx, {
      userId: me.id,
      action: "UPDATE",
      entity: "user",
      entityId: id,
      summary: password ? `Edited user ${name} and reset password` : `Edited user ${name}`,
      before: snapshot(old),
      after: snapshot(row),
    });
  });
}

// ---------------------------------------------------------------- business settings

/** Puts away the dashboard's Get started checklist for this business. */
export async function hideSetupChecklist(): Promise<ActionState> {
  const user = await requireOwner();
  return run(async (tx) => {
    if (await tx.setting.findFirst({ where: { key: SETUP_HIDDEN } })) return;
    await tx.setting.create({ data: { key: SETUP_HIDDEN, value: "1" } });
    await audit(tx, { userId: user.id, action: "UPDATE", entity: "setting", summary: "Hid the Get started checklist" });
  });
}

export async function saveBusinessSettings(fd: FormData): Promise<ActionState> {
  const user = await requireOwner();
  return run(async (tx) => {
    const values: Record<string, string> = {};
    for (const key of BUSINESS_KEYS) {
      const v = ((key === "businessName" ? str(fd, key, true) : str(fd, key)) ?? "").slice(0, 600);
      if (v.length > 600) throw new InputError("Too long");
      values[key] = v;
    }
    const trips = fd.get("trips") === "on";
    if (trips !== user.business.trips) {
      await tx.business.update({ where: { id: user.business.id }, data: { trips } });
      // trips need places to pick from: give a business that never had any a starting list
      if (trips && (await tx.option.count({ where: { kind: "PLACE" } })) === 0) {
        await tx.option.createMany({ data: ["Main godown", "Customer site"].map((name, i) => ({ kind: "PLACE", name, sortOrder: i + 1 })) });
      }
    }
    const before = await tx.setting.findMany();
    for (const [key, value] of Object.entries(values)) {
      const existing = await tx.setting.findFirst({ where: { key } });
      if (existing) await tx.setting.update({ where: { id: existing.id }, data: { value } });
      else await tx.setting.create({ data: { key, value } });
    }
    await audit(tx, {
      userId: user.id,
      action: "UPDATE",
      entity: "setting",
      summary: trips !== user.business.trips ? `Edited business details and turned trips ${trips ? "on" : "off"}` : "Edited business details",
      before: JSON.stringify(Object.fromEntries(before.map((b) => [b.key, b.value]))),
      after: JSON.stringify(values),
    });
  });
}
