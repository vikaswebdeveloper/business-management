import { startsWithTrips } from "../src/lib/provision";
import { DEMO_LOGIN } from "../src/lib/demo";
import { GENERAL, SHOP, TRANSPORT, samplePlanPayments, seedBusiness, wipe, type Cfg } from "../src/lib/sample-data";
import { raw } from "./client";
import { hashPassword } from "../src/lib/password";

// Starts a database from scratch with real accounts:
//   - the platform owner
//   - an administrator on the 5-business plan with two businesses full of sample data
//   - the public demo account (1-business plan, one business with sample data), shown on the login page
// It DELETES ALL DATA first. The emails and the password come from the environment, never from this file:
//   SETUP_PLATFORM_EMAIL, SETUP_ADMIN_EMAIL, SETUP_PASSWORD, CONFIRM_WIPE=yes

const YEAR = 365 * 86400000;

function env(name: string): string {
  const v = (process.env[name] ?? "").trim();
  if (!v) throw new Error(`Set ${name}`);
  return v;
}

async function login(role: string, email: string, name: string, password: string, orgId: number | null) {
  const e = email.toLowerCase();
  // sign-up uses the email as the username too, so these log in the same way
  return raw.user.create({
    data: { username: e, email: e, emailVerifiedAt: new Date(), name, role, orgId, passwordHash: await hashPassword(password) },
  });
}

async function business(orgId: number, cfg: Cfg, enteredBy: number) {
  const b = await raw.business.create({ data: { orgId, name: cfg.name, type: cfg.type, trips: startsWithTrips(cfg.type) } });
  await seedBusiness(raw, b.id, cfg, [enteredBy]);
  return b;
}

async function main() {
  if (process.env.CONFIRM_WIPE !== "yes") {
    console.log("This DELETES ALL DATA (every customer, business, entry and login). Run again with CONFIRM_WIPE=yes.");
    return;
  }
  const platformEmail = env("SETUP_PLATFORM_EMAIL");
  const adminEmail = env("SETUP_ADMIN_EMAIL");
  const password = env("SETUP_PASSWORD");

  await wipe(raw);

  await login("PLATFORM", platformEmail, "Platform Owner", password, null);

  const org = await raw.organization.create({
    data: { name: "Laxmi Group", businessLimit: 5, planCode: "S5Y", paidUntil: new Date(Date.now() + YEAR) },
  });
  const admin = await login("ADMIN", adminEmail, "Administrator", password, org.id);
  await business(org.id, TRANSPORT, admin.id);
  await business(org.id, SHOP, admin.id);
  await samplePlanPayments(raw, org.id);

  // the demo never runs out, so visitors always get in
  const demoOrg = await raw.organization.create({
    data: { name: "Demo account", businessLimit: 1, planCode: "S1Y", paidUntil: new Date(Date.now() + 10 * YEAR), internalNote: "Public demo shown on the login page. Password changes, payments and switching the business off are blocked." },
  });
  const demo = await login("ADMIN", DEMO_LOGIN.email, "Demo User", DEMO_LOGIN.password, demoOrg.id);
  await business(demoOrg.id, GENERAL, demo.id);

  const users = await raw.user.findMany({ select: { username: true, role: true }, orderBy: { id: "asc" } });
  console.log("\nLogins:");
  for (const u of users) console.log(`  ${u.role.padEnd(9)} ${u.username}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await raw.$disconnect();
  });
