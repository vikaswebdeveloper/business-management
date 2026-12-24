"use server";

import { requireOwner } from "@/lib/auth";
import { audit, snapshot } from "@/lib/audit";
import { InputError, dateOf, run, str } from "@/lib/action-helpers";
import type { ActionState } from "@/lib/action-types";
import { todayDate } from "@/lib/dates";
import { isReturnType, isValidPeriodFor, moneyInput, parsePeriodCode, returnLabel } from "@/lib/gst-filing";
import { itcBills, rule42Key } from "@/lib/gst-round2";

/** Marks a GST return as filed for a period, with its ARN and what was paid. Filing again updates the record. */
export async function markFiled(fd: FormData): Promise<ActionState> {
  const user = await requireOwner();
  return run(async (tx) => {
    const returnType = String(fd.get("returnType") ?? "");
    if (!isReturnType(returnType)) throw new InputError("Choose the return");
    const period = String(fd.get("period") ?? "");
    if (!isValidPeriodFor(returnType, period)) throw new InputError("Choose the period of the return");
    const filedAt = dateOf(fd, "filedAt");
    if (filedAt > todayDate()) throw new InputError("The filing date cannot be in the future");
    const p = parsePeriodCode(period)!;
    if (filedAt < p.from) throw new InputError("The filing date is before the period starts");
    const arn = str(fd, "arn")?.toUpperCase().replace(/\s+/g, "") ?? null;
    if (arn && !/^[A-Z0-9]{10,20}$/.test(arn)) throw new InputError("The ARN has 15 letters and digits, for example AA0711260012345");
    const data = { filedAt, arn, taxPaid: moneyInput(fd.get("taxPaid")), interest: moneyInput(fd.get("interest")), lateFee: moneyInput(fd.get("lateFee")) };
    const old = await tx.gstFiling.findFirst({ where: { returnType, period } });
    const row = old ? await tx.gstFiling.update({ where: { id: old.id }, data }) : await tx.gstFiling.create({ data: { returnType, period, ...data } });
    await audit(tx, {
      userId: user.id,
      action: old ? "UPDATE" : "CREATE",
      entity: "gstFiling",
      entityId: row.id,
      summary: `Marked ${returnLabel(returnType)} for ${p.label} as filed${arn ? ` (ARN ${arn})` : ""}`,
      before: old ? snapshot(old) : null,
      after: snapshot(row),
    });
    return row.id;
  });
}

/** Removes a filing record (for example one marked by mistake). Entries of that period can then be edited freely. */
export async function unmarkFiled(id: number): Promise<ActionState> {
  const user = await requireOwner();
  return run(async (tx) => {
    const row = Number.isInteger(id) ? await tx.gstFiling.findFirst({ where: { id } }) : null;
    if (!row) throw new InputError("Filing not found");
    await tx.gstFiling.delete({ where: { id: row.id } });
    await audit(tx, {
      userId: user.id,
      action: "DELETE",
      entity: "gstFiling",
      entityId: row.id,
      summary: `Removed the filing of ${returnLabel(row.returnType)} for ${parsePeriodCode(row.period)?.label ?? row.period}`,
      before: snapshot(row),
    });
  });
}

/** Reverses the credit of a purchase bill not paid within 180 days, in proportion to the unpaid part (rule 37). */
export async function reverseItc(incomingId: number): Promise<ActionState> {
  const user = await requireOwner();
  const today = todayDate();
  const bill = (await itcBills(today)).find((b) => b.id === incomingId);
  return run(async (tx) => {
    if (!bill) throw new InputError("Purchase not found");
    if (bill.toReverse <= 0) throw new InputError("Nothing to reverse on this bill: it is paid, recent, or already reversed");
    await tx.incoming.update({ where: { id: bill.id }, data: { itcReversed: bill.toReverse, itcReversedAt: today } });
    await audit(tx, {
      userId: user.id,
      action: "UPDATE",
      entity: "incoming",
      entityId: bill.id,
      summary: `Reversed input tax credit of ${bill.toReverse.toFixed(2)} on bill ${bill.no}: not paid within 180 days`,
    });
  });
}

/** Claims the credit again once a bill whose credit was reversed is paid in full. */
export async function reclaimItc(incomingId: number): Promise<ActionState> {
  const user = await requireOwner();
  const today = todayDate();
  const bill = (await itcBills(today)).find((b) => b.id === incomingId);
  return run(async (tx) => {
    if (!bill) throw new InputError("Purchase not found");
    if (!bill.reclaimable) throw new InputError("This bill is not fully paid yet, or its credit was not reversed");
    // a negative amount records the reclaim and its date (see src/lib/gst-round2.ts loadItcAdjustments)
    await tx.incoming.update({ where: { id: bill.id }, data: { itcReversed: -bill.itcReversed, itcReversedAt: today } });
    await audit(tx, {
      userId: user.id,
      action: "UPDATE",
      entity: "incoming",
      entityId: bill.id,
      summary: `Reclaimed input tax credit of ${bill.itcReversed.toFixed(2)} on bill ${bill.no} after paying the supplier`,
    });
  });
}

/** Records the rule 42 and 43 reversal of a month; it is then reported in GSTR-3B table 4 (B)(1). Zero removes it. */
export async function saveRule42(fd: FormData): Promise<ActionState> {
  const user = await requireOwner();
  return run(async (tx) => {
    const month = String(fd.get("month") ?? "");
    const p = parsePeriodCode(month);
    if (!p || p.cadence !== "month") throw new InputError("Choose the month");
    const heads = { iamt: moneyInput(fd.get("iamt")), camt: moneyInput(fd.get("camt")), samt: moneyInput(fd.get("samt")), csamt: moneyInput(fd.get("csamt")) };
    const key = rule42Key(month);
    const total = heads.iamt + heads.camt + heads.samt + heads.csamt;
    const old = await tx.setting.findFirst({ where: { key } });
    if (total === 0) {
      if (old) await tx.setting.delete({ where: { id: old.id } });
    } else if (old) await tx.setting.update({ where: { id: old.id }, data: { value: JSON.stringify(heads) } });
    else await tx.setting.create({ data: { key, value: JSON.stringify(heads) } });
    await audit(tx, {
      userId: user.id,
      action: "UPDATE",
      entity: "setting",
      summary: total === 0 ? `Removed the rule 42/43 credit reversal for ${p.label}` : `Recorded a rule 42/43 credit reversal of ${total.toFixed(2)} for ${p.label}`,
    });
  });
}
