import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { newToken, sha256 } from "@/lib/password";
import { SESSION_COOKIE, STAFF_HOME } from "@/lib/constants";

const SESSION_DAYS = 30;

export type CurrentUser = { id: number; username: string; name: string; role: "OWNER" | "STAFF" };

export function isOwner(u: { role: string } | null | undefined): boolean {
  return u?.role === "OWNER";
}

export async function createSession(userId: number): Promise<void> {
  const token = newToken();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400000);
  // housekeeping: drop expired sessions and keep at most 10 active ones per user
  await db.session.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  const old = await db.session.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, skip: 9, select: { id: true } });
  if (old.length) await db.session.deleteMany({ where: { id: { in: old.map((o) => o.id) } } });
  await db.session.create({ data: { id: sha256(token), userId, expiresAt } });
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
    secure: process.env.NODE_ENV === "production" && process.env.INSECURE_COOKIES !== "1",
  });
}

export async function destroySession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await db.session.deleteMany({ where: { id: sha256(token) } });
  jar.delete(SESSION_COOKIE);
}

export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  await connection();
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = await db.session.findUnique({
    where: { id: sha256(token) },
    include: { user: true },
  });
  if (!session) return null;
  if (session.expiresAt.getTime() < Date.now() || !session.user.active) return null;
  const u = session.user;
  return { id: u.id, username: u.username, name: u.name, role: u.role === "OWNER" ? "OWNER" : "STAFF" };
});

export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export async function requireOwner(): Promise<CurrentUser> {
  const user = await requireUser();
  if (!isOwner(user)) redirect(STAFF_HOME);
  return user;
}

// ---- brute force guard, stored in the database so it works on every server
import { headers } from "next/headers";
import { IP_MAX_FAILS, USER_MAX_FAILS, afterFailure, isLockedState } from "@/lib/rate-limit";

export async function clientIp(): Promise<string> {
  const h = await headers();
  const fwd = h.get("x-forwarded-for")?.split(",")[0]?.trim();
  return (fwd || h.get("x-real-ip") || "unknown").slice(0, 64);
}

export async function isLocked(username: string, ip: string): Promise<boolean> {
  const rows = await db.loginAttempt.findMany({ where: { key: { in: [`u:${username}`, `ip:${ip}`] } } });
  return rows.some((r) => isLockedState(r));
}

async function bump(key: string, max: number) {
  const old = await db.loginAttempt.findUnique({ where: { key } });
  const next = afterFailure(old, max);
  await db.loginAttempt.upsert({ where: { key }, update: next, create: { key, ...next } });
}

export async function recordFailure(username: string, ip: string): Promise<void> {
  await bump(`u:${username}`, USER_MAX_FAILS);
  await bump(`ip:${ip}`, IP_MAX_FAILS);
}

export async function clearFailures(username: string): Promise<void> {
  await db.loginAttempt.deleteMany({ where: { key: `u:${username}` } });
}
