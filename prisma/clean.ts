// Removes ALL business data (entries, parties, items, lists, audit log) and keeps users and business settings.
// Use it once to get rid of the demo data before real use:  npm run db:clean
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });

async function main() {
  if (process.env.CONFIRM_CLEAN !== "yes") {
    console.log("This deletes all entries, parties, items, staff and lists. Run again with CONFIRM_CLEAN=yes to continue.");
    return;
  }
  await db.stockAdjustment.deleteMany();
  await db.returnLine.deleteMany();
  await db.returnDoc.deleteMany();
  await db.staffPayment.deleteMany();
  await db.expense.deleteMany();
  await db.payment.deleteMany();
  await db.outgoingLine.deleteMany();
  await db.outgoing.deleteMany();
  await db.incomingLine.deleteMany();
  await db.incoming.deleteMany();
  await db.staff.deleteMany();
  await db.party.deleteMany();
  await db.item.deleteMany();
  await db.option.deleteMany();
  await db.auditLog.deleteMany();
  console.log("Business data removed. Users and business details were kept. Add your lists, items, clients and suppliers in Settings.");
}

main().finally(() => db.$disconnect());
