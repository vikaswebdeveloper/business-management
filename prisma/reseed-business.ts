import { GENERAL, SHOP, TRANSPORT, seedBusiness, type Cfg } from "../src/lib/sample-data";
import { raw } from "./client";

// Re-creates the sample data of one administrator's sample businesses (matched by name), keeping everything
// else: logins and passwords, the plan and its payments, other businesses, emails and site settings.
//   RESEED_ADMIN_EMAIL=admin@example.com CONFIRM_RESEED=yes npm run db:reseed-business
// It DELETES the entries, products, clients, suppliers, staff and settings of those businesses first.

const CONFIGS: Cfg[] = [TRANSPORT, SHOP, GENERAL];

async function main() {
  const email = (process.env.RESEED_ADMIN_EMAIL ?? "").trim().toLowerCase();
  if (!email) throw new Error("Set RESEED_ADMIN_EMAIL to the administrator's email");
  if (process.env.CONFIRM_RESEED !== "yes") {
    console.log("This deletes and re-creates the sample data of that administrator's sample businesses. Run again with CONFIRM_RESEED=yes.");
    return;
  }
  const admin = await raw.user.findFirst({ where: { OR: [{ username: email }, { email }], role: "ADMIN" } });
  if (!admin?.orgId) throw new Error(`No administrator with the email ${email}`);
  const businesses = await raw.business.findMany({ where: { orgId: admin.orgId }, orderBy: { id: "asc" } });

  for (const b of businesses) {
    const cfg = CONFIGS.find((c) => c.name === b.name);
    if (!cfg) {
      console.log(`Skipped "${b.name}": not a sample business.`);
      continue;
    }
    const t0 = Date.now();
    await raw.$transaction(
      async (tx) => {
        const here = { businessId: b.id };
        // entries first (their lines go with them), then the lists they point to; logins are kept
        await tx.auditLog.deleteMany({ where: here });
        await tx.journal.deleteMany({ where: here });
        await tx.ledgerAccount.deleteMany({ where: here });
        await tx.gstFiling.deleteMany({ where: here });
        await tx.order.deleteMany({ where: here }); // its lines go with it
        await tx.stockAdjustment.deleteMany({ where: here });
        await tx.returnDoc.deleteMany({ where: here });
        await tx.staffPayment.deleteMany({ where: here });
        await tx.expense.deleteMany({ where: here });
        await tx.payment.deleteMany({ where: here });
        await tx.outgoing.deleteMany({ where: here });
        await tx.incoming.deleteMany({ where: here });
        await tx.staff.deleteMany({ where: here });
        await tx.party.deleteMany({ where: here });
        await tx.itemRate.deleteMany({ where: { item: here } });
        await tx.item.deleteMany({ where: here });
        await tx.option.deleteMany({ where: here });
        await tx.setting.deleteMany({ where: here });
        await tx.branch.deleteMany({ where: here });
      },
      { timeout: 120_000 },
    );
    await seedBusiness(raw, b.id, cfg, [admin.id], true);
    console.log(`Re-created "${b.name}" in ${Math.round((Date.now() - t0) / 1000)}s.`);
  }
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await raw.$disconnect();
  });
