import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { rawDb } from "@/lib/db-raw";
import { newToken, sha256 } from "@/lib/password";
import { SESSION_COOKIE, STAFF_HOME } from "@/lib/constants";
import { graceEnds, subscriptionState, type SubscriptionState } from "@/lib/plans";
import { IP_MAX_FAILS, USER_MAX_FAILS, afterFailure, isLockedState } from "@/lib/rate-limit";
import { isDemoLogin } from "@/lib/demo";

const SESSION_DAYS = 30;
/** The platform owner can change every customer's plan, so that login expires much sooner. */
const PLATFORM_SESSION_HOURS = 12;

/**
 * PLATFORM: runs the whole service (customers, subscriptions, support).
 * ADMIN:    the customer. Can open every business of the organisation and switch between them.
 * OWNER:    full access inside one business.
 * STAFF:    adds entries inside one business.
 */
export type Role = "PLATFORM" | "ADMIN" | "OWNER" | "STAFF";
export type BusinessType = "GENERAL" | "SHOP" | "TRANSPORT";
/** trips: this business records vehicle, driver and route on its purchases and sales */
export type ActiveBusiness = { id: number; name: string; type: BusinessType; trips: boolean };

export type PlanInfo = { state: SubscriptionState; paidUntil: Date | null; graceEnds: Date | null; limit: number; planCode: string | null };

export type CurrentUser = {
  id: number;
  username: string;
  name: string;
  role: Role;
  orgId: number | null;
  business: ActiveBusiness | null;
  plan: PlanInfo;
  /** ADMIN only: the switched-on businesses of the organisation, by name (for the business switcher) */
  businesses: { id: number; name: string }[];
};
export type BusinessUser = CurrentUser & { business: ActiveBusiness };

const ROLES: Role[] = ["PLATFORM", "ADMIN", "OWNER", "STAFF"];
const asRole = (r: string): Role => (ROLES.includes(r as Role) ? (r as Role) : "STAFF");
const asType = (t: string): BusinessType => (t === "SHOP" || t === "TRANSPORT" ? t : "GENERAL");

/** Owner-level rights inside a business: the business owner, and the admin who owns the organisation. */
export function isOwner(u: { role: string } | null | undefined): boolean {
  return u?.role === "OWNER" || u?.role === "ADMIN";
}
export const isAdmin = (u: { role: string } | null | undefined) => u?.role === "ADMIN";
export const isPlatform = (u: { role: string } | null | undefined) => u?.role === "PLATFORM";

/** Where a person starts after logging in. */
export function homeFor(u: { role: string; business: unknown }): string {
  if (u.role === "PLATFORM") return "/platform";
  if (u.role === "ADMIN") return u.business ? "/dashboard" : "/businesses";
  if (u.role === "OWNER") return "/dashboard";
  return STAFF_HOME;
}

export async function createSession(userId: number, businessId: number | null = null, role?: string): Promise<void> {
  const token = newToken();
  const life = role === "PLATFORM" ? PLATFORM_SESSION_HOURS * 3600000 : SESSION_DAYS * 86400000;
  const expiresAt = new Date(Date.now() + life);
  // housekeeping: drop expired sessions and keep at most 10 active ones per user
  await rawDb.session.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  const old = await rawDb.session.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, skip: 9, select: { id: true } });
  if (old.length) await rawDb.session.deleteMany({ where: { id: { in: old.map((o) => o.id) } } });
  await rawDb.session.create({ data: { id: sha256(token), userId, expiresAt, businessId } });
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
  if (token) await rawDb.session.deleteMany({ where: { id: sha256(token) } });
  jar.delete(SESSION_COOKIE);
}

/** Remembers which business an ADMIN is working in. The caller must already have checked that it belongs to them. */
export async function setActiveBusiness(businessId: number | null): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return;
  await rawDb.session.updateMany({ where: { id: sha256(token) }, data: { businessId } });
}

export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  await connection();
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = await rawDb.session.findUnique({
    where: { id: sha256(token) },
    // one round trip: the session, the user, the organisation with its businesses, and the user's own business
    include: {
      user: {
        include: {
          org: { include: { businesses: { where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true, type: true, trips: true } } } },
          business: { select: { id: true, name: true, type: true, trips: true, active: true, orgId: true } },
        },
      },
    },
  });
  if (!session) return null;
  const u = session.user;
  if (session.expiresAt.getTime() < Date.now() || !u.active) return null;
  if (u.org && !u.org.active) return null; // a suspended customer cannot use the app

  const role = asRole(u.role);
  const state = subscriptionState(u.org?.paidUntil);
  const plan: PlanInfo = {
    state,
    paidUntil: u.org?.paidUntil ?? null,
    graceEnds: u.org?.paidUntil ? graceEnds(u.org.paidUntil) : null,
    limit: u.org?.businessLimit ?? 0,
    planCode: u.org?.planCode ?? null,
  };
  // business logins are closed while there is no running plan (NONE, LOCKED); only the administrator can still log in to renew
  if ((role === "OWNER" || role === "STAFF") && (state === "NONE" || state === "LOCKED")) return null;
  let business: ActiveBusiness | null = null;
  if (role === "OWNER" || role === "STAFF") {
    // a business login only ever works inside its own business, and only while that business is switched on
    const b = u.business;
    if (!u.businessId || !u.orgId || !b || b.orgId !== u.orgId || !b.active) return null;
    business = { id: b.id, name: b.name, type: asType(b.type), trips: b.trips };
  } else if (role === "ADMIN" && session.businessId && u.orgId) {
    // the admin's pick, but only if it is still a switched-on business of their own organisation
    const b = u.org?.businesses.find((x) => x.id === session.businessId);
    if (b) business = { id: b.id, name: b.name, type: asType(b.type), trips: b.trips };
  }
  const businesses = role === "ADMIN" ? (u.org?.businesses ?? []).map((x) => ({ id: x.id, name: x.name })) : [];
  return { id: u.id, username: u.username, name: u.name, role, orgId: u.orgId, business, plan, businesses };
});

/** Any logged-in person (platform owner, admin or business user). */
export async function requireSession(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

/** A logged-in person who is working inside a business. Others are sent to where they belong. */
export async function requireUser(): Promise<BusinessUser> {
  const user = await requireSession();
  if (user.role === "PLATFORM") redirect("/platform");
  if (!user.business) redirect(user.role === "ADMIN" ? "/businesses" : "/login");
  // an administrator whose plan has run out can only open Billing
  if (user.role === "ADMIN" && (user.plan.state === "NONE" || user.plan.state === "LOCKED")) redirect("/billing");
  return user as BusinessUser;
}

export async function requireOwner(): Promise<BusinessUser> {
  const user = await requireUser();
  if (!isOwner(user)) redirect(STAFF_HOME);
  return user;
}

export async function requireAdmin(): Promise<CurrentUser & { orgId: number }> {
  const user = await requireSession();
  if (user.role === "PLATFORM") redirect("/platform");
  if (user.role !== "ADMIN" || !user.orgId) redirect(homeFor(user));
  return user as CurrentUser & { orgId: number };
}

export async function requirePlatform(): Promise<CurrentUser> {
  const user = await requireSession();
  if (user.role !== "PLATFORM") redirect(homeFor(user));
  return user;
}

// ---- brute force guard, stored in the database so it works on every server
/**
 * The visitor's IP address, for rate limits. Headers set by the host itself come first: on Vercel the client cannot
 * fake x-vercel-forwarded-for or x-real-ip. X-Forwarded-For is only used when neither exists (local runs, tests).
 */
export async function clientIp(): Promise<string> {
  const h = await headers();
  const first = (v: string | null) => v?.split(",")[0]?.trim() || "";
  return (first(h.get("x-vercel-forwarded-for")) || first(h.get("x-real-ip")) || first(h.get("x-forwarded-for")) || "unknown").slice(0, 64);
}

export async function isLocked(username: string, ip: string): Promise<boolean> {
  // the shared demo login is never locked by name, or one person could lock everyone out; the network limit still applies
  const keys = isDemoLogin(username) ? [`ip:${ip}`] : [`u:${username}`, `ip:${ip}`];
  const rows = await rawDb.loginAttempt.findMany({ where: { key: { in: keys } } });
  return rows.some((r) => isLockedState(r));
}

async function bump(key: string, max: number) {
  const old = await rawDb.loginAttempt.findUnique({ where: { key } });
  const next = afterFailure(old, max);
  await rawDb.loginAttempt.upsert({ where: { key }, update: next, create: { key, ...next } });
}

export async function recordFailure(username: string, ip: string): Promise<void> {
  if (!isDemoLogin(username)) await bump(`u:${username}`, USER_MAX_FAILS);
  await bump(`ip:${ip}`, IP_MAX_FAILS);
}

export async function clearFailures(username: string): Promise<void> {
  await rawDb.loginAttempt.deleteMany({ where: { key: `u:${username}` } });
}
