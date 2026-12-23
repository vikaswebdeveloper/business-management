"use server";

import { DEMO_BLOCKED, isDemoLogin } from "@/lib/demo";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireAdmin, setActiveBusiness } from "@/lib/auth";
import { ownBusiness } from "@/lib/org";
import { subscriptionState } from "@/lib/plans";
import { audit } from "@/lib/audit";
import { hashPassword } from "@/lib/password";
import { passwordProblem } from "@/lib/password-policy";
import { EMAIL_RE, emailName, emailTaken, normaliseEmail } from "@/lib/login-email";
import { BUSINESS_TYPES, provisionBusiness, startsWithTrips, type BusinessKind } from "@/lib/provision";
import { InputError, oneOf, runPlain, str } from "@/lib/action-helpers";
import type { ActionState } from "@/lib/action-types";


/** An admin picks which of their businesses they are working in. Business logins can never do this: each is tied to one business. */
export async function switchBusiness(id: number, to: "dashboard" | "logins" = "dashboard"): Promise<void> {
  const admin = await requireAdmin();
  const b = await ownBusiness(admin.orgId, id);
  if (!b) redirect("/businesses");
  await setActiveBusiness(b.id);
  revalidatePath("/", "layout");
  redirect(to === "logins" ? "/settings?tab=users" : "/dashboard");
}

export async function createBusiness(fd: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  return runPlain(async (tx) => {
    const name = str(fd, "name", true);
    if (name.length < 2) throw new InputError("Business name is too short");
    const type = oneOf(fd, "type", BUSINESS_TYPES.map((t) => t.value) as readonly BusinessKind[], "GENERAL");
    const ownerName = str(fd, "ownerName", true);
    const email = normaliseEmail(fd.get("email"));
    if (!EMAIL_RE.test(email)) throw new InputError("Enter a valid email address for the owner's login");
    const password = str(fd, "password", true);
    const problem = passwordProblem(password, emailName(email));
    if (problem) throw new InputError(problem);

    const org = await tx.organization.findUnique({ where: { id: admin.orgId } });
    if (!org || !org.active) throw new InputError("Your account is switched off");
    if (subscriptionState(org.paidUntil) !== "ACTIVE") throw new InputError("Your plan is not active. Renew it in Billing to add a business.");
    const count = await tx.business.count({ where: { orgId: org.id } });
    if (count >= org.businessLimit) {
      throw new InputError(`Your plan allows ${org.businessLimit} ${org.businessLimit === 1 ? "business" : "businesses"}. Upgrade your plan to add more.`);
    }
    if (await emailTaken(tx, email)) throw new InputError("This email already has a login");

    const business = await tx.business.create({ data: { orgId: org.id, name, type, trips: startsWithTrips(type) } });
    await provisionBusiness(tx, { businessId: business.id, type, name });
    const owner = await tx.user.create({
      // the administrator vouches for the address, so it can log in straight away and use Forgot password
      data: { username: email, email, emailVerifiedAt: new Date(), name: ownerName, role: "OWNER", orgId: org.id, businessId: business.id, passwordHash: await hashPassword(password) },
    });
    await audit(tx, {
      userId: admin.id,
      businessId: business.id,
      action: "CREATE",
      entity: "business",
      entityId: business.id,
      summary: `Created business ${name} with login ${email}`,
      after: JSON.stringify({ name, type, owner: owner.username }),
    });
  });
}

export async function renameBusiness(fd: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  if (isDemoLogin(admin.username)) return { ok: false, error: DEMO_BLOCKED };
  const id = Number.parseInt(String(fd.get("id") ?? ""), 10);
  return runPlain(async (tx) => {
    const name = str(fd, "name", true);
    if (name.length < 2) throw new InputError("Business name is too short");
    const b = Number.isInteger(id) ? await tx.business.findFirst({ where: { id, orgId: admin.orgId } }) : null;
    if (!b) throw new InputError("Business not found");
    await tx.business.update({ where: { id: b.id }, data: { name } });
    const existing = await tx.setting.findFirst({ where: { businessId: b.id, key: "businessName" } });
    if (existing) await tx.setting.update({ where: { id: existing.id }, data: { value: name } });
    await audit(tx, { userId: admin.id, businessId: b.id, action: "UPDATE", entity: "business", entityId: b.id, summary: `Renamed business to ${name}`, before: JSON.stringify({ name: b.name }), after: JSON.stringify({ name }) });
  });
}

export async function setBusinessActive(id: number, active: boolean): Promise<ActionState> {
  const admin = await requireAdmin();
  if (isDemoLogin(admin.username)) return { ok: false, error: DEMO_BLOCKED };
  return runPlain(async (tx) => {
    const b = Number.isInteger(id) ? await tx.business.findFirst({ where: { id, orgId: admin.orgId } }) : null;
    if (!b) throw new InputError("Business not found");
    if (active) {
      const org = await tx.organization.findUnique({ where: { id: admin.orgId } });
      if (subscriptionState(org?.paidUntil) !== "ACTIVE") throw new InputError("Your plan is not active. Renew it in Billing first.");
    }
    await tx.business.update({ where: { id: b.id }, data: { active } });
    if (!active) {
      // sign everyone in that business out, and take it away from the admin's own session if it was open there
      await tx.session.deleteMany({ where: { user: { businessId: b.id } } });
      await tx.session.updateMany({ where: { businessId: b.id }, data: { businessId: null } });
    }
    await audit(tx, { userId: admin.id, businessId: b.id, action: active ? "ACTIVATE" : "DEACTIVATE", entity: "business", entityId: b.id, summary: `${active ? "Switched on" : "Switched off"} business ${b.name}` });
  });
}
