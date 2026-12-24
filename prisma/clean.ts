// Removes ALL customer data: every organisation, business, entry and login, and keeps only the platform owner logins.
// Use it once to get rid of the demo data before real use:  CONFIRM_CLEAN=yes npm run db:clean
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { dbUrl } from "../src/lib/db-url";

const raw = new PrismaClient({ adapter: new PrismaPg({ connectionString: dbUrl(process.env.DATABASE_URL) }) });

async function main() {
  if (process.env.CONFIRM_CLEAN !== "yes") {
    console.log("This deletes every customer, business, entry and login (platform owner logins are kept).");
    console.log("Run again with CONFIRM_CLEAN=yes to continue.");
    return;
  }
  await raw.session.deleteMany({ where: { user: { role: { not: "PLATFORM" } } } });
  await raw.loginAttempt.deleteMany();
  await raw.auditLog.deleteMany();
  await raw.journal.deleteMany();
  await raw.ledgerAccount.deleteMany();
  await raw.gstFiling.deleteMany();
  await raw.orderLine.deleteMany();
  await raw.order.deleteMany();
  await raw.stockAdjustment.deleteMany();
  await raw.returnLine.deleteMany();
  await raw.returnDoc.deleteMany();
  await raw.staffPayment.deleteMany();
  await raw.expense.deleteMany();
  await raw.payment.deleteMany();
  await raw.outgoingLine.deleteMany();
  await raw.outgoing.deleteMany();
  await raw.incomingLine.deleteMany();
  await raw.incoming.deleteMany();
  await raw.staff.deleteMany();
  await raw.party.deleteMany();
  await raw.itemRate.deleteMany();
  await raw.item.deleteMany();
  await raw.option.deleteMany();
  await raw.setting.deleteMany();
  await raw.branch.deleteMany();
  await raw.user.deleteMany({ where: { role: { not: "PLATFORM" } } });
  await raw.business.deleteMany();
  await raw.organization.deleteMany();
  console.log("All customer data removed. Platform owner logins were kept.");
}

main().finally(() => raw.$disconnect());
