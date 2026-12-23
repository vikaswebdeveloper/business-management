"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { rawDb } from "@/lib/db-raw";
import {
  clearFailures,
  clientIp,
  createSession,
  destroySession,
  homeFor,
  isLocked,
  recordFailure,
  requireSession,
} from "@/lib/auth";
import { audit } from "@/lib/audit";
import { passwordProblem } from "@/lib/password-policy";
import { DUMMY_HASH, hashPassword, verifyPassword } from "@/lib/password";
import { subscriptionState } from "@/lib/plans";
import { safeNext } from "@/lib/safe-redirect";
import type { ActionState } from "@/lib/action-types";
import { DEMO_BLOCKED, isDemoLogin } from "@/lib/demo";
import { DEMO_OFF, getSiteInfo } from "@/lib/site-settings";

export async function login(fd: FormData): Promise<ActionState> {
  const username = String(fd.get("username") ?? "").trim().toLowerCase();
  const password = String(fd.get("password") ?? "");
  const next = safeNext(String(fd.get("next") ?? ""));
  if (!username || !password) return { ok: false, error: "Enter your email and password" };
  // the demo email is public, so saying it is switched off gives nothing away
  if (isDemoLogin(username) && !(await getSiteInfo()).demoEnabled) return { ok: false, error: DEMO_OFF };
  const ip = await clientIp();
  if (username.length > 120 || password.length > 256) return { ok: false, error: "Wrong email or password" };
  if (await isLocked(username, ip)) return { ok: false, error: "Too many failed attempts. Try again in 15 minutes." };

  // logins are email addresses; older logins may still have a plain username
  const user = await rawDb.user.findFirst({ where: { OR: [{ username }, { email: username }] }, include: { org: true, business: true } });
  const valid = await verifyPassword(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !user.active || !valid) {
    await recordFailure(username, ip);
    return { ok: false, error: "Wrong email or password" };
  }
  await clearFailures(username);

  // The password is right, so it is safe to say why the login cannot be used.
  if (user.email && !user.emailVerifiedAt) {
    return { ok: false, code: "unverified", error: "Please confirm your email first. We sent you a link when you signed up." };
  }
  if (user.org && !user.org.active) return { ok: false, error: "This account is switched off. Please contact support." };
  if ((user.role === "OWNER" || user.role === "STAFF") && ["NONE", "LOCKED"].includes(subscriptionState(user.org?.paidUntil))) {
    return { ok: false, error: "The subscription for this business has ended. Ask your administrator to renew it." };
  }
  if ((user.role === "OWNER" || user.role === "STAFF") && !(user.business && user.business.active)) {
    return { ok: false, error: "This business is switched off. Ask your administrator." };
  }

  // an admin with a single business goes straight into it
  let businessId: number | null = null;
  if (user.role === "OWNER" || user.role === "STAFF") businessId = user.businessId;
  if (user.role === "ADMIN" && user.orgId) {
    const list = await rawDb.business.findMany({ where: { orgId: user.orgId, active: true }, select: { id: true }, take: 2 });
    if (list.length === 1) businessId = list[0].id;
  }
  await createSession(user.id, user.role === "ADMIN" ? businessId : null, user.role);
  await audit(rawDb, {
    userId: user.id,
    businessId: user.businessId ?? businessId,
    action: "LOGIN",
    entity: "session",
    summary: `${user.name} logged in`,
  });
  const home = homeFor({ role: user.role, business: businessId });
  // only follow ?next= when this person may open it: keep the app and the platform apart
  const mayFollow =
    next && next !== "/" && (user.role === "PLATFORM" ? next.startsWith("/platform") : !next.startsWith("/platform"));
  redirect(mayFollow ? next : home);
}

export async function logout(): Promise<void> {
  await destroySession();
  redirect("/login");
}

export async function changePassword(fd: FormData): Promise<ActionState> {
  const me = await requireSession();
  if (isDemoLogin(me.username)) return { ok: false, error: DEMO_BLOCKED };
  const current = String(fd.get("current") ?? "");
  const next = String(fd.get("next") ?? "");
  const confirm = String(fd.get("confirm") ?? "");
  if (!current || !next || !confirm) return { ok: false, error: "Fill in all three fields" };
  const problem = passwordProblem(next, me.username);
  if (problem) return { ok: false, error: problem };
  if (next !== confirm) return { ok: false, error: "New passwords do not match" };
  const user = await rawDb.user.findUnique({ where: { id: me.id } });
  if (!user || !(await verifyPassword(current, user.passwordHash))) {
    return { ok: false, error: "Current password is wrong" };
  }
  const passwordHash = await hashPassword(next);
  await rawDb.$transaction(async (tx) => {
    await tx.user.update({ where: { id: me.id }, data: { passwordHash } });
    await tx.session.deleteMany({ where: { userId: me.id } });
    await audit(tx, { userId: me.id, businessId: user.businessId, action: "PASSWORD", entity: "user", entityId: me.id, summary: "Changed own password" });
  });
  await createSession(me.id, me.role === "ADMIN" ? (me.business?.id ?? null) : null, me.role);
  revalidatePath("/", "layout");
  return { ok: true, at: Date.now() };
}
