"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import {
  clearFailures,
  clientIp,
  createSession,
  destroySession,
  isLocked,
  recordFailure,
  requireUser,
} from "@/lib/auth";
import { audit } from "@/lib/audit";
import { passwordProblem } from "@/lib/password-policy";
import { DUMMY_HASH, hashPassword, verifyPassword } from "@/lib/password";
import { safeNext } from "@/lib/safe-redirect";
import { STAFF_HOME } from "@/lib/constants";
import type { ActionState } from "@/lib/action-types";

export async function login(fd: FormData): Promise<ActionState> {
  const username = String(fd.get("username") ?? "").trim().toLowerCase();
  const password = String(fd.get("password") ?? "");
  const next = safeNext(String(fd.get("next") ?? ""));
  if (!username || !password) return { ok: false, error: "Enter username and password" };
  const ip = await clientIp();
  if (username.length > 64 || password.length > 256) return { ok: false, error: "Wrong username or password" };
  if (await isLocked(username, ip)) return { ok: false, error: "Too many failed attempts. Try again in 15 minutes." };

  const user = await db.user.findUnique({ where: { username } });
  const valid = await verifyPassword(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !user.active || !valid) {
    await recordFailure(username, ip);
    return { ok: false, error: "Wrong username or password" };
  }
  await clearFailures(username);
  await createSession(user.id);
  await audit(db, {
    userId: user.id,
    action: "LOGIN",
    entity: "session",
    summary: `${user.name} logged in`,
  });
  const isOwner = user.role === "OWNER";
  if (next && next !== "/" && (isOwner || next !== "/dashboard")) redirect(next);
  redirect(isOwner ? "/dashboard" : STAFF_HOME);
}

export async function logout(): Promise<void> {
  await destroySession();
  redirect("/login");
}

export async function changePassword(fd: FormData): Promise<ActionState> {
  const me = await requireUser();
  const current = String(fd.get("current") ?? "");
  const next = String(fd.get("next") ?? "");
  const confirm = String(fd.get("confirm") ?? "");
  if (!current || !next || !confirm) return { ok: false, error: "Fill in all three fields" };
  const problem = passwordProblem(next, me.username);
  if (problem) return { ok: false, error: problem };
  if (next !== confirm) return { ok: false, error: "New passwords do not match" };
  const user = await db.user.findUnique({ where: { id: me.id } });
  if (!user || !(await verifyPassword(current, user.passwordHash))) {
    return { ok: false, error: "Current password is wrong" };
  }
  const passwordHash = await hashPassword(next);
  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id: me.id }, data: { passwordHash } });
    await tx.session.deleteMany({ where: { userId: me.id } });
    await audit(tx, { userId: me.id, action: "PASSWORD", entity: "user", entityId: me.id, summary: "Changed own password" });
  });
  await createSession(me.id);
  revalidatePath("/", "layout");
  return { ok: true, at: Date.now() };
}
