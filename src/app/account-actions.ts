"use server";

import { isDemoLogin } from "@/lib/demo";
import { revalidatePath } from "next/cache";
import { rawDb } from "@/lib/db-raw";
import { clientIp } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { appUrl, mails, sendEmail } from "@/lib/email";
import { hashPassword } from "@/lib/password";
import { passwordProblem } from "@/lib/password-policy";
import { consumeToken, issueToken, tokenIsLive } from "@/lib/tokens";
import { hit } from "@/lib/throttle";
import type { ActionState } from "@/lib/action-types";
import { SIGNUPS_CLOSED, getSiteInfo } from "@/lib/site-settings";

const EMAIL_RE = /^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/;
const PHONE_RE = /^\+?\d{10,13}$/;

const clean = (v: FormDataEntryValue | null, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const emailOf = (v: FormDataEntryValue | null) => String(v ?? "").trim().toLowerCase().slice(0, 120);
const localPart = (email: string) => email.split("@")[0];
const TOO_MANY: ActionState = { ok: false, error: "Too many requests. Please try again in a while." };

/** Creates a customer: one organisation (no plan yet) and its administrator login. The email address is the login name. */
export async function signup(fd: FormData): Promise<ActionState> {
  if (!(await getSiteInfo()).signupsOpen) return { ok: false, error: SIGNUPS_CLOSED };
  const name = clean(fd.get("name"), 60);
  const company = clean(fd.get("company"), 80);
  const email = emailOf(fd.get("email"));
  const phone = String(fd.get("phone") ?? "").replace(/[\s-]/g, "");
  const password = String(fd.get("password") ?? "");
  const confirm = String(fd.get("confirm") ?? "");

  if (name.length < 2) return { ok: false, error: "Enter your full name" };
  if (company.length < 2) return { ok: false, error: "Enter your company or business name" };
  if (!EMAIL_RE.test(email)) return { ok: false, error: "Enter a valid email address" };
  if (phone && !PHONE_RE.test(phone)) return { ok: false, error: "Enter a valid mobile number, or leave it empty" };
  const problem = passwordProblem(password, localPart(email));
  if (problem) return { ok: false, error: problem };
  if (password !== confirm) return { ok: false, error: "Passwords do not match" };
  if (fd.get("agree") !== "on") return { ok: false, error: "Please accept the terms and privacy policy" };

  const ip = await clientIp();
  if (!(await hit(`signup:ip:${ip}`, 8))) return TOO_MANY;

  // always hash, so the time taken does not reveal whether the email is already registered
  const passwordHash = await hashPassword(password);
  const existing = await rawDb.user.findFirst({ where: { OR: [{ email }, { username: email }] } });
  if (existing) {
    if (await hit(`mail:${email}`, 4)) await sendEmail(mails.exists(email, existing.name, `${appUrl()}/login`));
    return { ok: true, at: Date.now() };
  }

  const user = await rawDb.$transaction(async (tx) => {
    const org = await tx.organization.create({ data: { name: company, businessLimit: 0 } });
    const u = await tx.user.create({
      data: { username: email, email, phone: phone || null, name, role: "ADMIN", orgId: org.id, passwordHash },
    });
    await audit(tx, { userId: u.id, action: "CREATE", entity: "user", entityId: u.id, summary: `New customer ${company}` });
    return u;
  });
  if (await hit(`mail:${email}`, 4)) {
    const token = await issueToken(user.id, "VERIFY");
    await sendEmail(mails.verify(email, name, `${appUrl()}/verify?token=${token}`));
  }
  return { ok: true, at: Date.now() };
}

/** Sends the confirmation link again. Always answers the same, so it cannot be used to find out who has an account. */
export async function resendVerification(fd: FormData): Promise<ActionState> {
  const email = emailOf(fd.get("email"));
  const ip = await clientIp();
  if (!(await hit(`resend:ip:${ip}`, 10))) return TOO_MANY;
  if (EMAIL_RE.test(email) && (await hit(`mail:${email}`, 4))) {
    const user = await rawDb.user.findUnique({ where: { email } });
    if (user && user.active && !user.emailVerifiedAt) {
      const token = await issueToken(user.id, "VERIFY");
      await sendEmail(mails.verify(email, user.name, `${appUrl()}/verify?token=${token}`));
    }
  }
  return { ok: true, at: Date.now() };
}

/** Called from the page the confirmation email links to (a button, so mail scanners cannot use the link up). */
export async function verifyEmail(fd: FormData): Promise<ActionState> {
  const userId = await consumeToken(String(fd.get("token") ?? ""), "VERIFY");
  if (!userId) return { ok: false, error: "This link has expired or was already used. Log in to get a new one." };
  await rawDb.$transaction(async (tx) => {
    await tx.user.update({ where: { id: userId }, data: { emailVerifiedAt: new Date() } });
    await audit(tx, { userId, action: "UPDATE", entity: "user", entityId: userId, summary: "Confirmed email address" });
  });
  return { ok: true, at: Date.now() };
}

export async function forgotPassword(fd: FormData): Promise<ActionState> {
  const email = emailOf(fd.get("email"));
  if (!EMAIL_RE.test(email)) return { ok: false, error: "Enter the email address you signed up with" };
  const ip = await clientIp();
  if (!(await hit(`forgot:ip:${ip}`, 10))) return TOO_MANY;
  if (await hit(`mail:${email}`, 4)) {
    const user = await rawDb.user.findUnique({ where: { email } });
    if (user && user.active && !isDemoLogin(user.username)) {
      const token = await issueToken(user.id, "RESET");
      await sendEmail(mails.reset(email, user.name, `${appUrl()}/reset-password?token=${token}`));
    }
  }
  return { ok: true, at: Date.now() };
}

export async function resetPassword(fd: FormData): Promise<ActionState> {
  const token = String(fd.get("token") ?? "");
  const password = String(fd.get("password") ?? "");
  const confirm = String(fd.get("confirm") ?? "");
  if (!(await tokenIsLive(token, "RESET"))) return { ok: false, error: "This link has expired or was already used. Ask for a new one." };
  const problem = passwordProblem(password);
  if (problem) return { ok: false, error: problem };
  if (password !== confirm) return { ok: false, error: "Passwords do not match" };

  const passwordHash = await hashPassword(password);
  const userId = await consumeToken(token, "RESET");
  if (!userId) return { ok: false, error: "This link has expired or was already used. Ask for a new one." };
  const user = await rawDb.user.findUnique({ where: { id: userId } });
  if (!user) return { ok: false, error: "This link is not valid" };
  await rawDb.$transaction(async (tx) => {
    // the link came to this mailbox, so it also proves the address
    await tx.user.update({ where: { id: userId }, data: { passwordHash, emailVerifiedAt: user.emailVerifiedAt ?? new Date() } });
    await tx.session.deleteMany({ where: { userId } });
    await tx.loginAttempt.deleteMany({ where: { key: `u:${user.username}` } });
    await audit(tx, { userId, businessId: user.businessId, action: "PASSWORD", entity: "user", entityId: userId, summary: "Reset password by email" });
  });
  revalidatePath("/", "layout");
  return { ok: true, at: Date.now() };
}
