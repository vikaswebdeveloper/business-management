import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../src/generated/prisma/client";
import { dbUrl } from "../../src/lib/db-url";
import { scopeTo, withCancelled } from "../../src/lib/tenant";

/** A cancelled invoice keeps its number but must not count anywhere: every read of sales skips it unless asked. */
const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("cancelled invoices", () => {
  const raw = new PrismaClient({ adapter: new PrismaPg({ connectionString: dbUrl(url) }) });
  const tag = `cancel-${Date.now()}`;
  let orgId = 0;
  let bid = 0;
  let db: ReturnType<typeof scopeTo>;
  let keptId = 0;
  let cancelledId = 0;

  beforeAll(async () => {
    orgId = (await raw.organization.create({ data: { name: tag, businessLimit: 1 } })).id;
    bid = (await raw.business.create({ data: { orgId, name: tag } })).id;
    db = scopeTo(raw, async () => bid);
    const item = await db.item.create({ data: { name: "Bulb", unit: "Pcs" } });
    const party = await db.party.create({ data: { type: "CLIENT", name: "Client" } });
    const sale = (no: string, amount: number, cancelled: boolean) =>
      db.outgoing.create({
        data: {
          date: new Date("2026-05-05T00:00:00Z"),
          partyId: party.id,
          amount,
          taxable: amount,
          invoiceNo: no,
          cancelled,
          lines: { create: [{ itemId: item.id, quantity: "10", rate: String(amount / 10), amount: String(amount) }] },
        },
      });
    keptId = (await sale("INV/26-27/0001", 100, false)).id;
    cancelledId = (await sale("INV/26-27/0002", 900, true)).id;
  });

  afterAll(async () => {
    await raw.outgoingLine.deleteMany({ where: { outgoing: { businessId: bid } } });
    await raw.outgoing.deleteMany({ where: { businessId: bid } });
    await raw.item.deleteMany({ where: { businessId: bid } });
    await raw.party.deleteMany({ where: { businessId: bid } });
    await raw.business.delete({ where: { id: bid } });
    await raw.organization.delete({ where: { id: orgId } });
    await raw.$disconnect();
  });

  it("lists, counts and totals skip it", async () => {
    expect((await db.outgoing.findMany()).map((o) => o.id)).toEqual([keptId]);
    expect(await db.outgoing.count()).toBe(1);
    expect(Number((await db.outgoing.aggregate({ _sum: { amount: true } }))._sum.amount)).toBe(100);
    expect(await db.outgoing.findUnique({ where: { id: cancelledId } })).toBeNull();
    expect((await db.outgoing.groupBy({ by: ["partyId"], _sum: { amount: true } }))[0]._sum.amount?.toString()).toBe("100");
  });

  it("its lines do not reduce stock", async () => {
    const sold = await db.outgoingLine.aggregate({ _sum: { quantity: true } });
    expect(Number(sold._sum.quantity)).toBe(10);
    const byItem = await db.outgoingLine.groupBy({ by: ["itemId"], where: { outgoing: { date: { gte: new Date("2026-01-01") } } }, _sum: { quantity: true } });
    expect(Number(byItem[0]._sum.quantity)).toBe(10);
  });

  it("can still be found when asked for", async () => {
    expect((await db.outgoing.findMany({ where: { cancelled: true } })).map((o) => o.id)).toEqual([cancelledId]);
    const all = await db.outgoing.findMany({ where: withCancelled({ invoiceNo: { startsWith: "INV/26-27/" } }), orderBy: { id: "asc" } });
    expect(all.map((o) => o.invoiceNo)).toEqual(["INV/26-27/0001", "INV/26-27/0002"]);
  });
});
