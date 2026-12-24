import type { PrismaClient } from "../generated/prisma/client";
import { DEMO_LOGIN } from "./demo";
import { hashPassword } from "./password";
import { GENERAL, seedBusiness } from "./sample-data";

const YEAR = 365 * 86400000;

/**
 * Puts the public demo account back to a clean state: one general business with fresh sample data dated up to today.
 * Everything visitors added is removed, including extra logins they created inside it. Nothing outside the demo
 * account is touched. Runs every week (see vercel.json) and can be run by hand with `npm run db:reset-demo`.
 */
export async function resetDemo(raw: PrismaClient): Promise<{ businessId: number } | null> {
  const demo = await raw.user.findFirst({ where: { username: DEMO_LOGIN.email, role: "ADMIN" } });
  if (!demo?.orgId) return null;
  const orgId = demo.orgId;
  const businesses = await raw.business.findMany({ where: { orgId }, orderBy: { id: "asc" }, select: { id: true } });
  const ids = businesses.map((b) => b.id);
  const visitors = (await raw.user.findMany({ where: { orgId, id: { not: demo.id } }, select: { id: true } })).map((u) => u.id);

  const businessId = await raw.$transaction(
    async (tx) => {
      const inDemo = { businessId: { in: ids } };
      // entries first (their lines go with them), then the lists they point to, then the extra logins
      await tx.auditLog.deleteMany({ where: { OR: [inDemo, { userId: { in: [demo.id, ...visitors] } }] } });
      await tx.journal.deleteMany({ where: inDemo });
      await tx.ledgerAccount.deleteMany({ where: inDemo });
      await tx.gstFiling.deleteMany({ where: inDemo });
      await tx.order.deleteMany({ where: inDemo }); // quotations and purchase orders, with their lines
      await tx.stockAdjustment.deleteMany({ where: inDemo });
      await tx.returnDoc.deleteMany({ where: inDemo });
      await tx.staffPayment.deleteMany({ where: inDemo });
      await tx.expense.deleteMany({ where: inDemo });
      await tx.payment.deleteMany({ where: inDemo });
      await tx.outgoing.deleteMany({ where: inDemo });
      await tx.incoming.deleteMany({ where: inDemo });
      await tx.staff.deleteMany({ where: inDemo });
      await tx.party.deleteMany({ where: inDemo });
      await tx.itemRate.deleteMany({ where: { item: inDemo } });
      await tx.item.deleteMany({ where: inDemo });
      await tx.option.deleteMany({ where: inDemo });
      await tx.setting.deleteMany({ where: inDemo });
      await tx.branch.deleteMany({ where: inDemo });
      await tx.user.deleteMany({ where: { id: { in: visitors } } });
      await tx.session.updateMany({ where: { userId: demo.id }, data: { businessId: null } });

      // keep one business (the first) and put it back as it started
      const [keep, ...extra] = ids;
      if (extra.length) await tx.business.deleteMany({ where: { id: { in: extra } } });
      const b = keep
        ? await tx.business.update({ where: { id: keep }, data: { name: GENERAL.name, type: GENERAL.type, trips: false, active: true } })
        : await tx.business.create({ data: { orgId, name: GENERAL.name, type: GENERAL.type } });

      await tx.organization.update({ where: { id: orgId }, data: { active: true, businessLimit: 1, planCode: "S1Y", paidUntil: new Date(Date.now() + 10 * YEAR) } });
      await tx.user.update({ where: { id: demo.id }, data: { name: "Demo User", active: true, passwordHash: await hashPassword(DEMO_LOGIN.password) } });
      await tx.loginAttempt.deleteMany({ where: { key: `u:${DEMO_LOGIN.email}` } });
      return b.id;
    },
    { timeout: 60_000 },
  );

  // fresh lists, settings and sample entries, dated up to today
  await seedBusiness(raw, businessId, GENERAL, [demo.id], true);
  return { businessId };
}
