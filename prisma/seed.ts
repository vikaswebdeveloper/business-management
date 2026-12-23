import { provisionBusiness, startsWithTrips } from "../src/lib/provision";
import { GENERAL, SHOP, TRANSPORT, addUser as addUserTo, samplePlanPayments, seedBusiness, wipe } from "../src/lib/sample-data";
import { raw } from "./client";

const addUser = (role: string, username: string, name: string, password: string, orgId: number | null, businessId: number | null) =>
  addUserTo(raw, role, username, name, password, orgId, businessId);
import { DEMO_LOGIN } from "../src/lib/demo";
import { hashPassword } from "../src/lib/password";

// Test and local data: deletes everything, then creates the demo customers. See sample-data.ts for the sample entries.

async function main() {
  // The seed deletes ALL data: businesses, customers, logins, everything. Refuse to run it on a remote database
  // unless it is explicitly confirmed.
  const url = process.env.DATABASE_URL ?? "";
  const local = /@(localhost|127.0.0.1)[:/]/.test(url);
  if (!local && process.env.CONFIRM_SEED !== "yes") {
    console.log("Refusing to seed a remote database: this DELETES everything (all businesses, entries and logins).");
    console.log("If that is really what you want, run it again with CONFIRM_SEED=yes");
    return;
  }
  await wipe(raw);
  await raw.siteSetting.deleteMany(); // tests start from the default website details

  const platformPw = process.env.SEED_PLATFORM_PASSWORD ?? "platform@1234";
  const adminPw = process.env.SEED_ADMIN_PASSWORD ?? "admin@1234";
  await addUser("PLATFORM", "platform", "Platform Owner", platformPw, null, null);

  const org = await raw.organization.create({ data: { name: "Demo Traders", businessLimit: 5, planCode: "S5Y", paidUntil: new Date(Date.now() + 365 * 86400000) } });
  await addUser("ADMIN", "admin", "Demo Administrator", adminPw, org.id, null);
  await samplePlanPayments(raw, org.id); // two monthly payments, then the yearly 5-business pack

  console.log("Logins created:");
  console.log("  platform owner   platform / " + platformPw);
  console.log("  administrator    admin / " + adminPw);
  for (const cfg of [TRANSPORT, SHOP]) {
    const business = await raw.business.create({ data: { orgId: org.id, name: cfg.name, type: cfg.type, trips: startsWithTrips(cfg.type) } });
    const [ou, on, op] = cfg.logins!.owner;
    const [su, sn, sp] = cfg.logins!.staff;
    await addUser("OWNER", ou, on, op, org.id, business.id);
    await addUser("STAFF", su, sn, sp, org.id, business.id);
    console.log(`  ${cfg.name}:  ${ou} / ${op}   ${su} / ${sp}`);
    await seedBusiness(raw, business.id, cfg);
  }

  // The public demo account shown on the login page: one general business with sample data
  const demoOrg = await raw.organization.create({ data: { name: "Demo account", businessLimit: 1, planCode: "S1Y", paidUntil: new Date(Date.now() + 10 * 365 * 86400000) } });
  const demo = await raw.user.create({
    data: { username: DEMO_LOGIN.email, email: DEMO_LOGIN.email, emailVerifiedAt: new Date(), name: "Demo User", role: "ADMIN", orgId: demoOrg.id, passwordHash: await hashPassword(DEMO_LOGIN.password) },
  });
  const demoBiz = await raw.business.create({ data: { orgId: demoOrg.id, name: GENERAL.name, type: GENERAL.type } });
  await seedBusiness(raw, demoBiz.id, GENERAL, [demo.id]);
  console.log(`  demo account:  ${DEMO_LOGIN.email} / ${DEMO_LOGIN.password}`);

  // Customers whose plan has ended, for testing the grace period and the lock. Each has one small business.
  for (const [orgName, adminUser, ownerUser, daysAgo] of [
    ["Grace Traders", "graceadmin", "graceowner", 3],
    ["Locked Traders", "lockedadmin", "lockedowner", 30],
  ] as const) {
    const o = await raw.organization.create({
      data: { name: orgName, businessLimit: 1, planCode: "S1M", paidUntil: new Date(Date.now() - daysAgo * 86400000) },
    });
    await addUser("ADMIN", adminUser, orgName + " admin", "lapsed@12345", o.id, null);
    const b = await raw.business.create({ data: { orgId: o.id, name: orgName + " shop", type: "SHOP" } });
    await addUser("OWNER", ownerUser, orgName + " owner", "lapsed@12345", o.id, b.id);
    await provisionBusiness(raw, { businessId: b.id, type: "SHOP", name: b.name });
    console.log(`  ${orgName} (plan ended ${daysAgo} days ago):  ${adminUser}, ${ownerUser} / lapsed@12345`);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await raw.$disconnect();
  });
