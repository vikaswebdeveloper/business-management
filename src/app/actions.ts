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
  oneOf,
  parseLines,
  run,
  str,
  type LineInput,
  type Tx,
} from "@/lib/action-helpers";
import { lineAmount } from "@/lib/money";
import { BUSINESS_KEYS, OPTION_KIND_VALUES, SETUP_HIDDEN } from "@/lib/constants";
import { IMAGE_KEYS } from "@/lib/print-options";
import { GST_RATES, GST_STATES, PARTY_GST_TYPES, isValidGstin, isValidHsn, isValidUin, normaliseGstin } from "@/lib/gst";
import { businessGst, computeDocTax, expenseTax } from "@/lib/gst-server";
import { parseItemExtra, parseItemOpening } from "@/lib/gst-input";
import { paymentTaxData } from "@/lib/payment-tax-server";
import { purchaseTds, saleTcs } from "@/lib/doc-tds-server";
import { assertNotFiled, markAmendment } from "@/lib/gst-filing";
import { assertSameGstin, branchFromForm, docNoFor } from "@/lib/branches-server";
import { todayDate } from "@/lib/dates";

const idOf = (fd: FormData): number | null => {
  const v = fd.get("id");
  const n = typeof v === "string" ? Number.parseInt(v, 10) : NaN;
  return Number.isFinite(n) ? n : null;
};

/** Product prices are fixed: staff entries always use the current price list, with no discount. The owner may change both. */
async function fixRates(tx: Tx, lines: LineInput[], kind: "sell" | "buy", role: string): Promise<LineInput[]> {
  if (isOwner({ role })) return lines;
  const items = await tx.item.findMany({ where: { id: { in: lines.map((l) => l.itemId) } } });
  const price = new Map(items.map((i) => [i.id, String(kind === "sell" ? i.defaultRate : i.purchaseRate)]));
  return lines.map((l) => {
    const rate = price.get(l.itemId) ?? l.rate;
    return { ...l, rate, discountPct: "0", amount: lineAmount(l.quantity, rate) };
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

/** placeOfSupply from the form: a known state code, or null to use the default */
function posOf(fd: FormData): string | null {
  const v = str(fd, "placeOfSupply");
  return v && v in GST_STATES ? v : null;
}

export async function saveIncoming(fd: FormData): Promise<ActionState> {
  const user = await requireUser();
  const id = idOf(fd);
  if (id !== null) await requireOwner();
  return run(async (tx) => {
    const raw = await fixRates(tx, parseLines(fd), "buy", user.role);
    const partyId = intId(fd, "partyId", true)!;
    const party = await tx.party.findUnique({ where: { id: partyId } });
    if (!party || party.type !== "SUPPLIER") throw new InputError("Choose a supplier");
    await assertOwned(tx, { option: [intId(fd, "typeId")], item: raw.map((l) => l.itemId) });
    const reverseCharge = fd.get("reverseCharge") === "on";
    const branch = await branchFromForm(tx, fd); // extra GSTIN, src/lib/branches.ts
    const { lines, header } = await computeDocTax(tx, { lines: raw, party, side: "purchase", placeOfSupply: posOf(fd), reverseCharge, date: dateOf(fd), branchState: branch?.stateCode });
    // import of goods: the bill of entry is the tax document for the IGST paid at customs
    const imported = party.gstType === "OVERSEAS";
    const boeDate = imported ? str(fd, "billOfEntryDate") : null;
    const portCode = imported ? (str(fd, "portCode")?.toUpperCase() ?? null) : null;
    if (portCode && !/^[A-Z0-9]{6}$/.test(portCode)) throw new InputError("Port code must be 6 letters or digits (for example INNSA1)");
    const data = {
      date: dateOf(fd),
      partyId,
      typeId: intId(fd, "typeId"),
      truckNo: str(fd, "truckNo")?.toUpperCase() ?? null,
      driverName: str(fd, "driverName"),
      fromPlace: str(fd, "fromPlace"),
      toPlace: str(fd, "toPlace"),
      freight: decimal(fd, "freight"),
      billNo: str(fd, "billNo"),
      note: str(fd, "note"),
      ...header,
      reverseCharge,
      // input tax credit is claimed unless the owner marks it as blocked
      itcEligible: fd.has("itcEligible__present") ? fd.get("itcEligible") === "on" : true,
      billOfEntryNo: imported ? str(fd, "billOfEntryNo") : null,
      billOfEntryDate: boeDate ? dateOf(fd, "billOfEntryDate") : null,
      portCode,
      branchId: branch?.id ?? null,
      // TDS we deduct (194Q), src/lib/doc-tds-server.ts
      ...(await purchaseTds(tx, fd, { partyId, taxable: header.taxable, amount: header.amount, id })),
    };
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
      return row.id;
    }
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
    return id;
  });
}

export async function saveOutgoing(fd: FormData): Promise<ActionState> {
  const user = await requireUser();
  const id = idOf(fd);
  if (id !== null) await requireOwner();
  return run(async (tx) => {
    const raw = await fixRates(tx, parseLines(fd), "sell", user.role);
    const partyId = intId(fd, "partyId", true)!;
    const party = await tx.party.findUnique({ where: { id: partyId } });
    if (!party || party.type !== "CLIENT") throw new InputError("Choose a client");
    await assertOwned(tx, { option: [intId(fd, "typeId")], item: raw.map((l) => l.itemId) });
    const reverseCharge = fd.get("reverseCharge") === "on";
    const branch = await branchFromForm(tx, fd); // extra GSTIN, src/lib/branches.ts
    const { lines, header, lut } = await computeDocTax(tx, {
      lines: raw,
      party,
      side: "sale",
      placeOfSupply: posOf(fd),
      reverseCharge,
      lut: fd.get("lut") === "on",
      transport: user.business.type === "TRANSPORT",
      date: dateOf(fd),
      branchState: branch?.stateCode,
    });
    const distance = str(fd, "distanceKm");
    const distanceKm = distance === null ? null : Number.parseInt(distance, 10);
    if (distanceKm !== null && (!Number.isFinite(distanceKm) || distanceKm < 0 || distanceKm > 4000)) throw new InputError("Distance must be between 0 and 4000 km");
    const ackDate = str(fd, "ackDate");
    const data = {
      date: dateOf(fd),
      partyId,
      typeId: intId(fd, "typeId"),
      truckNo: str(fd, "truckNo")?.toUpperCase() ?? null,
      driverName: str(fd, "driverName"),
      fromPlace: str(fd, "fromPlace"),
      toPlace: str(fd, "toPlace"),
      challanNo: str(fd, "challanNo"),
      status: oneOf(fd, "status", ["DELIVERED", "PENDING"] as const, "DELIVERED"),
      note: str(fd, "note"),
      ...header,
      reverseCharge,
      lut,
      distanceKm,
      ewayBillNo: str(fd, "ewayBillNo"),
      irn: str(fd, "irn"),
      ackNo: str(fd, "ackNo"),
      ackDate: ackDate ? dateOf(fd, "ackDate") : null,
      // TCS collected on the sale, src/lib/doc-tds-server.ts
      ...saleTcs(fd, header.amount),
      branchId: branch?.id ?? null,
    };
    const biz = await businessGst(tx);
    if (id === null) {
      const invoiceNo = await docNoFor(tx, "invoice", user.business.id, data.date, biz.invoicePrefix, branch);
      const row = await tx.outgoing.create({ data: { ...data, invoiceNo, createdById: user.id, lines: { create: lines } } });
      await audit(tx, {
        userId: user.id,
        action: "CREATE",
        entity: "outgoing",
        entityId: row.id,
        summary: `Added delivery ${invoiceNo} (${plural(lines.length, "item")})`,
        after: await docSnapshot(tx, "outgoing", row.id),
      });
      return row.id;
    }
    const before = await docSnapshot(tx, "outgoing", id);
    if (!before) throw new InputError("Entry not found");
    // an edited sale keeps its invoice number; a sale saved before GST numbering gets one now
    const old = await tx.outgoing.findUnique({ where: { id }, select: { invoiceNo: true, branchId: true } });
    assertSameGstin(old?.invoiceNo, old?.branchId, branch);
    const invoiceNo = old?.invoiceNo ?? (await docNoFor(tx, "invoice", user.business.id, data.date, biz.invoicePrefix, branch));
    // editing an invoice whose GSTR-1 is filed is an amendment (keeps the first number and date for table 9A)
    const amendment = await markAmendment(tx, "outgoing", id, todayDate());
    await tx.outgoing.update({ where: { id }, data: { ...data, ...amendment, invoiceNo, lines: { deleteMany: {}, create: lines } } });
    await audit(tx, {
      userId: user.id,
      action: "UPDATE",
      entity: "outgoing",
      entityId: id,
      summary: `Edited delivery ${invoiceNo}`,
      before,
      after: await docSnapshot(tx, "outgoing", id),
    });
    return id;
  });
}

export async function saveReturn(fd: FormData): Promise<ActionState> {
  const user = await requireUser();
  const id = idOf(fd);
  if (id !== null) await requireOwner();
  return run(async (tx) => {
    const direction = oneOf(fd, "direction", ["FROM_CLIENT", "TO_SUPPLIER"] as const, "FROM_CLIENT");
    const fromClient = direction === "FROM_CLIENT";
    const raw: LineInput[] = await fixRates(tx, parseLines(fd), fromClient ? "sell" : "buy", user.role);
    const partyId = intId(fd, "partyId", true)!;
    const party = await tx.party.findUnique({ where: { id: partyId } });
    if (fromClient && party?.type !== "CLIENT") throw new InputError("Choose a client");
    if (!fromClient && party?.type !== "SUPPLIER") throw new InputError("Choose a supplier");
    await assertOwned(tx, { item: raw.map((l) => l.itemId) });
    // a client return reverses a sale (credit note); a return to a supplier reverses a purchase (debit note)
    const branch = await branchFromForm(tx, fd); // extra GSTIN, src/lib/branches.ts
    const { lines, header } = await computeDocTax(tx, { lines: raw, party: party!, side: fromClient ? "sale" : "purchase", placeOfSupply: posOf(fd), date: dateOf(fd), branchState: branch?.stateCode });
    // the invoice (credit note) or purchase bill (debit note) the note is against: same party, this business, and
    // not cancelled (the scoped client hides other businesses' entries and cancelled invoices)
    const originalId = intId(fd, fromClient ? "originalOutgoingId" : "originalIncomingId");
    if (originalId !== null) {
      const original = fromClient
        ? await tx.outgoing.findFirst({ where: { id: originalId }, select: { partyId: true } })
        : await tx.incoming.findFirst({ where: { id: originalId }, select: { partyId: true } });
      if (!original) throw new InputError(fromClient ? "That invoice was not found or is cancelled" : "That purchase bill was not found");
      if (original.partyId !== partyId) throw new InputError(fromClient ? "The invoice belongs to another client" : "The purchase bill belongs to another supplier");
    }
    const reasonCode = str(fd, "reasonCode");
    if (reasonCode && !/^0[1-7]$/.test(reasonCode)) throw new InputError("Choose a GST reason");
    const data = {
      date: dateOf(fd),
      direction,
      partyId,
      reference: str(fd, "reference"),
      reason: str(fd, "reason"),
      note: str(fd, "note"),
      originalOutgoingId: fromClient ? originalId : null,
      originalIncomingId: fromClient ? null : originalId,
      reasonCode: reasonCode ?? null,
      ...header,
      branchId: branch?.id ?? null,
    };
    const kind = fromClient ? "credit" : "debit";
    if (id === null) {
      const noteNo = await docNoFor(tx, kind, user.business.id, data.date, undefined, branch);
      const row = await tx.returnDoc.create({ data: { ...data, noteNo, createdById: user.id, lines: { create: lines } } });
      await audit(tx, {
        userId: user.id,
        action: "CREATE",
        entity: "returnDoc",
        entityId: row.id,
        summary: `Added return ${noteNo} (${plural(lines.length, "item")})`,
        after: await docSnapshot(tx, "returnDoc", row.id),
      });
      return row.id;
    }
    const before = await docSnapshot(tx, "returnDoc", id);
    if (!before) throw new InputError("Entry not found");
    const old = await tx.returnDoc.findUnique({ where: { id }, select: { noteNo: true, direction: true, branchId: true } });
    assertSameGstin(old?.noteNo, old?.branchId, branch);
    const noteNo = old?.noteNo && old.direction === direction ? old.noteNo : await docNoFor(tx, kind, user.business.id, data.date, undefined, branch);
    const amendment = await markAmendment(tx, "returnDoc", id, todayDate());
    await tx.returnDoc.update({ where: { id }, data: { ...data, ...amendment, noteNo, lines: { deleteMany: {}, create: lines } } });
    await audit(tx, {
      userId: user.id,
      action: "UPDATE",
      entity: "returnDoc",
      entityId: id,
      summary: `Edited return ${noteNo}`,
      before,
      after: await docSnapshot(tx, "returnDoc", id),
    });
    return id;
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
    const taxData = await paymentTaxData(tx, fd, data); // TDS and GST on advances (src/lib/payment-tax-server.ts)
    if (id === null) {
      const row = await tx.payment.create({
        data: { ...data, ...taxData, chequeStatus: chequeNo ? "PENDING" : "", createdById: user.id },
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
      const row = await tx.payment.update({ where: { id }, data: { ...data, ...taxData, chequeStatus } });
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

/**
 * The optional GST part of an expense bill. The amount entered is the bill total including GST; the tax inside it is
 * worked out from the rate. Without a GST bill the whole amount is the taxable value and nothing can be claimed.
 */
/** ownState: the state of the GSTIN the expense is booked under (a branch or the main one). */
function expenseGst(fd: FormData, amount: number, ownState: string | null) {
  if (fd.get("gstBill") !== "on") return { supplierGstin: null, taxable: amount.toFixed(2), cgst: "0", sgst: "0", igst: "0", itcEligible: false };
  const gstin = normaliseGstin(str(fd, "supplierGstin"));
  if (gstin && !isValidGstin(gstin)) throw new InputError("The supplier's GSTIN is not valid");
  const rate = Number(str(fd, "gstRate") ?? "18");
  if (!(GST_RATES as readonly number[]).includes(rate)) throw new InputError("Choose a GST rate");
  // with the supplier's GSTIN the tax type follows from the two states; without it, from the box on the form
  const supplierState = gstin ? gstin.slice(0, 2) : null;
  const interState = supplierState && ownState ? supplierState !== ownState : fd.get("gstInterState") === "on";
  const tax = expenseTax(amount, rate, interState);
  return { supplierGstin: gstin || null, ...tax, itcEligible: !!gstin && fd.get("itcEligible") === "on" };
}

export async function saveExpense(fd: FormData): Promise<ActionState> {
  const user = await requireUser();
  const id = idOf(fd);
  if (id !== null) await requireOwner();
  return run(async (tx) => {
    const amount = decimal(fd, "amount", true);
    const branch = await branchFromForm(tx, fd);
    const ownState = branch ? branch.stateCode : (await businessGst(tx)).state;
    const data = {
      date: dateOf(fd),
      categoryId: intId(fd, "categoryId", true)!,
      amount,
      modeId: intId(fd, "modeId"),
      paidTo: str(fd, "paidTo"),
      note: str(fd, "note"),
      ...expenseGst(fd, Number(amount), ownState),
      branchId: branch?.id ?? null,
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

const PARTY_GST_VALUES = PARTY_GST_TYPES.map((t) => t.value);

/** GST details of a client or supplier. A registered dealer needs a valid GSTIN; its state comes from the GSTIN. */
function partyGst(fd: FormData) {
  const gstType = oneOf(fd, "gstType", PARTY_GST_VALUES, "UNREGISTERED");
  const gstin = normaliseGstin(str(fd, "gstin"));
  if (gstType === "UIN" ? !gstin || !isValidUin(gstin) : gstin && !isValidGstin(gstin)) throw new InputError(gstType === "UIN" ? "Enter the 15 character UIN" : "The GSTIN is not valid. Check it on the GST portal.");
  if (!gstin && (gstType === "REGULAR" || gstType === "COMPOSITION" || gstType === "SEZ")) throw new InputError("Enter the GSTIN of a registered party");
  const code = str(fd, "stateCode");
  if (code && !(code in GST_STATES)) throw new InputError("Choose a state");
  const pincode = str(fd, "pincode");
  if (pincode && !/^[1-9][0-9]{5}$/.test(pincode)) throw new InputError("PIN code must have 6 digits");
  const stateCode = gstin ? gstin.slice(0, 2) : (code ?? null);
  return { gstType, gstin: gstin || null, stateCode, pincode, ...(stateCode && !str(fd, "state") ? { state: GST_STATES[stateCode] } : {}) };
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
      ...partyGst(fd),
    };
    if (id === null) {
      const row = await tx.party.create({ data });
      await audit(tx, { userId: user.id, action: "CREATE", entity: "party", entityId: row.id, summary: `Added ${data.type === "CLIENT" ? "client" : "supplier"} ${row.name}`, after: snapshot(row) });
      return row.id;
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

/** GST details of a product: HSN or SAC code, tax rate, cess and whether its prices include the tax. */
function itemGst(fd: FormData) {
  const hsn = str(fd, "hsn")?.replace(/\s+/g, "") ?? null;
  if (hsn && !isValidHsn(hsn)) throw new InputError("HSN or SAC code must have 4, 6 or 8 digits");
  const rate = Number(str(fd, "gstRate") ?? "0");
  if (!(GST_RATES as readonly number[]).includes(rate)) throw new InputError("Choose a GST rate");
  const cess = Number(str(fd, "cessRate") ?? "0");
  if (!Number.isFinite(cess) || cess < 0 || cess > 400) throw new InputError("Cess must be between 0 and 400 percent");
  return {
    hsn,
    gstRate: String(rate),
    cessRate: String(cess),
    taxability: oneOf(fd, "taxability", ["TAXABLE", "EXEMPT", "NIL", "NON_GST"] as const, "TAXABLE"),
    rateIncludesTax: fd.get("rateIncludesTax") === "on",
  };
}

export async function saveItem(fd: FormData): Promise<ActionState> {
  const user = await requireOwner();
  const id = idOf(fd);
  return run(async (tx) => {
    const extra = parseItemExtra(fd);
    const opening = parseItemOpening(fd, extra.isService);
    const data = {
      name: str(fd, "name", true),
      unit: str(fd, "unit") ?? "Pcs",
      defaultRate: decimal(fd, "defaultRate"),
      purchaseRate: decimal(fd, "purchaseRate"),
      lowStockLevel: decimal(fd, "lowStockLevel"),
      ...itemGst(fd),
      ...extra,
      ...(opening ?? {}),
    };
    if (id === null) {
      const row = await tx.item.create({ data });
      await audit(tx, { userId: user.id, action: "CREATE", entity: "item", entityId: row.id, summary: `Added item ${row.name}`, after: snapshot(row) });
      return row.id;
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
        await assertNotFiled(tx, "outgoing", id, "delete");
        before = await docSnapshot(tx, "outgoing", id);
        if (before) await tx.outgoing.delete({ where: { id } });
        break;
      case "returnDoc":
        await assertNotFiled(tx, "returnDoc", id, "delete");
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
    // only the fields this form sends are saved, so the settings can be split over several forms
    const values: Record<string, string> = {};
    for (const key of BUSINESS_KEYS) {
      if (!fd.has(key)) continue;
      if (key === "roundOff" || key === "eInvoice") {
        // a checkbox after a hidden "false" input: on when any value is "true" or "on"
        values[key] = fd.getAll(key).some((v) => v === "true" || v === "on") ? "true" : "false";
        continue;
      }
      values[key] = ((key === "businessName" ? str(fd, key, true) : str(fd, key)) ?? "").slice(0, 600);
    }
    if ("gstin" in values) {
      const gstin = normaliseGstin(values.gstin);
      if (gstin && !isValidGstin(gstin)) throw new InputError("The GSTIN is not valid. Check it on the GST portal.");
      values.gstin = gstin;
      if (gstin) {
        values.gstState = gstin.slice(0, 2);
        if (!values.pan) values.pan = gstin.slice(2, 12);
      }
    }
    if ("gstScheme" in values) {
      if (!["REGULAR", "COMPOSITION", "UNREGISTERED"].includes(values.gstScheme)) throw new InputError("Choose a GST registration type");
      const gstin = values.gstin ?? (await tx.setting.findFirst({ where: { key: "gstin" } }))?.value ?? "";
      if (values.gstScheme !== "UNREGISTERED" && !gstin) throw new InputError("Enter your GSTIN, or choose Not registered");
    }
    if (values.gstState && !(values.gstState in GST_STATES)) throw new InputError("Choose your state");
    if (values.pan) {
      values.pan = values.pan.toUpperCase();
      if (!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(values.pan)) throw new InputError("PAN must look like ABCDE1234F");
    }
    if (values.pincode && !/^[1-9][0-9]{5}$/.test(values.pincode)) throw new InputError("PIN code must have 6 digits");
    if ("invoicePrefix" in values) {
      values.invoicePrefix = values.invoicePrefix.toUpperCase();
      if (values.invoicePrefix && !/^[A-Z0-9-]{1,6}$/.test(values.invoicePrefix)) throw new InputError("Invoice prefix: up to 6 letters or digits");
      // every GSTIN needs its own series, and CN/DN are the credit and debit note series
      const prefix = values.invoicePrefix || "INV";
      if (prefix === "CN" || prefix === "DN") throw new InputError("Invoice prefix: CN and DN are used for credit and debit notes");
      const clash = await tx.branch.findFirst({ where: { invoicePrefix: prefix }, select: { name: true } });
      if (clash) throw new InputError(`Invoice prefix ${prefix} is already used by the GSTIN ${clash.name}`);
    }
    if ("lutNumber" in values) values.lutNumber = values.lutNumber.toUpperCase().replace(/\s+/g, "").slice(0, 20);
    if (values.lutValidUpto && !/^\d{4}-\d{2}-\d{2}$/.test(values.lutValidUpto)) throw new InputError("LUT valid up to: choose a date");
    if (values.bankIfsc) {
      values.bankIfsc = values.bankIfsc.toUpperCase();
      if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(values.bankIfsc)) throw new InputError("IFSC must look like SBIN0001234");
    }
    // trips belong to the main business details form
    const trips = fd.has("businessName") ? fd.get("trips") === "on" : user.business.trips;
    if (trips !== user.business.trips) {
      await tx.business.update({ where: { id: user.business.id }, data: { trips } });
      // trips need places to pick from: give a business that never had any a starting list
      if (trips && (await tx.option.count({ where: { kind: "PLACE" } })) === 0) {
        await tx.option.createMany({ data: ["Main godown", "Customer site"].map((name, i) => ({ kind: "PLACE", name, sortOrder: i + 1 })) });
      }
    }
    // the logo and signature images stay out of the audit (they have their own action)
    const before = await tx.setting.findMany({ where: { key: { notIn: [...IMAGE_KEYS] } } });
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
