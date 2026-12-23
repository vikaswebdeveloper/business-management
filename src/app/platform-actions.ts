"use server";

import { revalidatePath } from "next/cache";
import { rawDb } from "@/lib/db-raw";
import { requirePlatform } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { appUrl, mails, sendEmail } from "@/lib/email";
import { issueToken } from "@/lib/tokens";
import { hit } from "@/lib/throttle";
import { InputError, runPlain } from "@/lib/action-helpers";
import type { ActionState } from "@/lib/action-types";

const DAY = 86_400_000;
const intIn = (v: unknown, min: number, max: number, label: string) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) throw new InputError(`${label} must be a whole number from ${min} to ${max}`);
  return n;
};
const orgOf = async (tx: Parameters<Parameters<typeof runPlain>[0]>[0], id: unknown) => {
  const org = Number.isInteger(Number(id)) ? await tx.organization.findUnique({ where: { id: Number(id) } }) : null;
  if (!org) throw new InputError("Customer not found");
  return org;
};

/** Switch a whole customer off (nobody in it can log in) or on again. No data is deleted. */
export async function setOrgActive(orgId: number, active: boolean): Promise<ActionState> {
  const me = await requirePlatform();
  return runPlain(async (tx) => {
    const org = await orgOf(tx, orgId);
    await tx.organization.update({ where: { id: org.id }, data: { active } });
    if (!active) await tx.session.deleteMany({ where: { user: { orgId: org.id } } });
    await audit(tx, { userId: me.id, action: active ? "ACTIVATE" : "DEACTIVATE", entity: "organization", entityId: org.id, summary: `${active ? "Switched on" : "Suspended"} customer ${org.name}` });
  });
}

/** Sets the plan by hand (custom plans, goodwill, corrections). A reason is required and is logged. */
export async function setOrgPlan(fd: FormData): Promise<ActionState> {
  const me = await requirePlatform();
  return runPlain(async (tx) => {
    const org = await orgOf(tx, fd.get("orgId"));
    const limit = intIn(fd.get("businessLimit"), 0, 500, "Number of businesses");
    const endText = String(fd.get("paidUntil") ?? "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(endText)) throw new InputError("Choose the date the plan ends");
    const end = new Date(`${endText}T23:59:59.000Z`);
    if (Number.isNaN(end.getTime()) || end.getTime() > Date.now() + 5 * 366 * DAY) throw new InputError("The end date is not valid");
    const reason = String(fd.get("reason") ?? "").trim().slice(0, 200);
    if (reason.length < 3) throw new InputError("Write a short reason");
    await tx.organization.update({ where: { id: org.id }, data: { businessLimit: limit, paidUntil: end, planCode: "CUSTOM" } });
    await audit(tx, {
      userId: me.id,
      action: "UPDATE",
      entity: "organization",
      entityId: org.id,
      summary: `Plan set by hand for ${org.name}: ${limit} businesses until ${endText}. ${reason}`,
      before: JSON.stringify({ limit: org.businessLimit, paidUntil: org.paidUntil, plan: org.planCode }),
      after: JSON.stringify({ limit, paidUntil: end, plan: "CUSTOM" }),
    });
  });
}

/** Adds free days (counted from today if the plan already ended). */
export async function addFreeDays(fd: FormData): Promise<ActionState> {
  const me = await requirePlatform();
  return runPlain(async (tx) => {
    const org = await orgOf(tx, fd.get("orgId"));
    const days = intIn(fd.get("days"), 1, 366, "Days");
    const base = org.paidUntil && org.paidUntil.getTime() > Date.now() ? org.paidUntil : new Date();
    const end = new Date(base.getTime() + days * DAY);
    await tx.organization.update({ where: { id: org.id }, data: { paidUntil: end, businessLimit: Math.max(org.businessLimit, 1) } });
    await audit(tx, { userId: me.id, action: "UPDATE", entity: "organization", entityId: org.id, summary: `Added ${days} free days for ${org.name}`, after: JSON.stringify({ paidUntil: end }) });
  });
}

export async function saveOrgNote(fd: FormData): Promise<ActionState> {
  const me = await requirePlatform();
  return runPlain(async (tx) => {
    const org = await orgOf(tx, fd.get("orgId"));
    const note = String(fd.get("note") ?? "").trim().slice(0, 1000);
    await tx.organization.update({ where: { id: org.id }, data: { internalNote: note || null } });
    await audit(tx, { userId: me.id, action: "UPDATE", entity: "organization", entityId: org.id, summary: `Edited private note of ${org.name}` });
  });
}

/** Emails the customer's administrator a password reset link (the platform owner never sees or sets passwords). */
export async function sendAdminReset(orgId: number): Promise<ActionState> {
  const me = await requirePlatform();
  const admin = await rawDb.user.findFirst({ where: { orgId, role: "ADMIN", active: true, email: { not: null } }, orderBy: { id: "asc" } });
  if (!admin?.email) return { ok: false, error: "This customer's administrator has no email address" };
  if (!(await hit(`mail:${admin.email}`, 4))) return { ok: false, error: "Too many emails were sent to this address. Try again later." };
  const token = await issueToken(admin.id, "RESET");
  const sent = await sendEmail(mails.reset(admin.email, admin.name, `${appUrl()}/reset-password?token=${token}`));
  await rawDb.$transaction(async (tx) => {
    await audit(tx, { userId: me.id, action: "PASSWORD", entity: "user", entityId: admin.id, summary: `Sent a password reset email to ${admin.email}` });
  });
  revalidatePath("/", "layout");
  return sent ? { ok: true, at: Date.now() } : { ok: false, error: "The email could not be sent. Check the email settings." };
}

/** For support: confirm an administrator's email by hand (for example after checking their identity by phone). */
export async function markAdminVerified(userId: number): Promise<ActionState> {
  const me = await requirePlatform();
  return runPlain(async (tx) => {
    const u = Number.isInteger(userId) ? await tx.user.findUnique({ where: { id: userId } }) : null;
    if (!u || u.role !== "ADMIN") throw new InputError("Administrator not found");
    await tx.user.update({ where: { id: u.id }, data: { emailVerifiedAt: u.emailVerifiedAt ?? new Date() } });
    await audit(tx, { userId: me.id, action: "UPDATE", entity: "user", entityId: u.id, summary: `Confirmed email of ${u.username} by hand` });
  });
}

export async function setEnquiryStatus(id: number, status: "OPEN" | "DONE"): Promise<ActionState> {
  await requirePlatform();
  return runPlain(async (tx) => {
    if (!Number.isInteger(id)) throw new InputError("Message not found");
    const r = await tx.enquiry.updateMany({ where: { id }, data: { status, handledAt: status === "DONE" ? new Date() : null } });
    if (r.count !== 1) throw new InputError("Message not found");
  });
}

export async function saveEnquiryNote(fd: FormData): Promise<ActionState> {
  await requirePlatform();
  return runPlain(async (tx) => {
    const id = intIn(fd.get("id"), 1, 2_000_000_000, "Message");
    const note = String(fd.get("note") ?? "").trim().slice(0, 1000);
    const r = await tx.enquiry.updateMany({ where: { id }, data: { note: note || null } });
    if (r.count !== 1) throw new InputError("Message not found");
  });
}
