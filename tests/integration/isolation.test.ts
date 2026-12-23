import { afterAll, beforeAll, describe, expect, it } from "vitest";
// (the second group at the bottom imports src/lib/org, which reads DATABASE_URL: point it at the test database)
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../src/generated/prisma/client";
import { dbUrl } from "../../src/lib/db-url";
import { NoBusinessError, ReadOnlyError, scopeTo } from "../../src/lib/tenant";

/**
 * The most important promise of a multi-business product: one business can never read or change another's data.
 * These tests try to break that promise with a real database.
 */
const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("business isolation", () => {
  const raw = new PrismaClient({ adapter: new PrismaPg({ connectionString: dbUrl(url) }) });
  const tag = `iso-${Date.now()}`;
  let orgId = 0;
  let A = 0;
  let B = 0;
  let dbA: ReturnType<typeof scopeTo>;
  let dbB: ReturnType<typeof scopeTo>;
  const ids = { itemA: 0, itemB: 0, partyA: 0, partyB: 0, outA: 0, outB: 0 };

  async function seedBusiness(db: ReturnType<typeof scopeTo>, label: string, amount: number) {
    const item = await db.item.create({ data: { name: "Shared name", unit: "Kg" } });
    await db.item.create({ data: { name: `${label} only`, unit: "Pcs" } });
    const party = await db.party.create({ data: { type: "CLIENT", name: `${label} client` } });
    const out = await db.outgoing.create({
      data: {
        date: new Date("2026-01-05T00:00:00Z"),
        partyId: party.id,
        amount,
        lines: { create: [{ itemId: item.id, quantity: "2", rate: String(amount / 2), amount: String(amount) }] },
      },
    });
    await db.option.create({ data: { kind: "UNIT", name: `${label} unit` } });
    await db.setting.create({ data: { key: "businessName", value: `${label} Ltd` } });
    return { item, party, out };
  }

  beforeAll(async () => {
    const org = await raw.organization.create({ data: { name: tag, businessLimit: 5 } });
    orgId = org.id;
    A = (await raw.business.create({ data: { orgId, name: `${tag} A` } })).id;
    B = (await raw.business.create({ data: { orgId, name: `${tag} B` } })).id;
    dbA = scopeTo(raw, async () => A);
    dbB = scopeTo(raw, async () => B);
    const a = await seedBusiness(dbA, "A", 100);
    const b = await seedBusiness(dbB, "B", 900);
    Object.assign(ids, { itemA: a.item.id, itemB: b.item.id, partyA: a.party.id, partyB: b.party.id, outA: a.out.id, outB: b.out.id });
  });

  afterAll(async () => {
    for (const bid of [A, B]) {
      await raw.outgoingLine.deleteMany({ where: { outgoing: { businessId: bid } } });
      await raw.outgoing.deleteMany({ where: { businessId: bid } });
      await raw.item.deleteMany({ where: { businessId: bid } });
      await raw.party.deleteMany({ where: { businessId: bid } });
      await raw.option.deleteMany({ where: { businessId: bid } });
      await raw.setting.deleteMany({ where: { businessId: bid } });
      await raw.auditLog.deleteMany({ where: { businessId: bid } });
    }
    await raw.business.deleteMany({ where: { orgId } });
    await raw.organization.delete({ where: { id: orgId } });
    await raw.$disconnect();
  });

  it("both businesses can use the same item name", async () => {
    expect(await raw.item.count({ where: { name: "Shared name", businessId: { in: [A, B] } } })).toBe(2);
  });

  it("lists only the business's own rows", async () => {
    expect((await dbA.item.findMany()).map((i) => i.name).sort()).toEqual(["A only", "Shared name"]);
    expect((await dbB.party.findMany()).map((p) => p.name)).toEqual(["B client"]);
    expect(await dbA.option.count()).toBe(1);
  });

  it("cannot find another business's row by its id", async () => {
    expect(await dbA.item.findUnique({ where: { id: ids.itemB } })).toBeNull();
    expect(await dbA.party.findFirst({ where: { id: ids.partyB } })).toBeNull();
    await expect(dbA.outgoing.findUniqueOrThrow({ where: { id: ids.outB } })).rejects.toThrow();
    expect(await dbB.outgoing.findUnique({ where: { id: ids.outB } })).not.toBeNull();
  });

  it("a filter that asks for another business is ignored, not obeyed", async () => {
    const rows = await dbA.item.findMany({ where: { businessId: B } });
    expect(rows.every((r) => r.businessId === A)).toBe(true);
    expect(await dbA.item.findMany({ where: { OR: [{ businessId: B }] } })).toEqual([]);
    expect(await dbA.item.findUnique({ where: { businessId_name: { businessId: B, name: "Shared name" } } })).toBeNull();
  });

  it("totals and groups only count the business's own data", async () => {
    expect((await dbA.outgoing.aggregate({ _sum: { amount: true } }))._sum.amount?.toString()).toBe("100");
    expect((await dbB.outgoing.aggregate({ _sum: { amount: true } }))._sum.amount?.toString()).toBe("900");
    const g = await dbA.outgoing.groupBy({ by: ["partyId"], _sum: { amount: true } });
    expect(g.map((x) => x.partyId)).toEqual([ids.partyA]);
    expect(await dbA.outgoing.count()).toBe(1);
  });

  it("line items are scoped through their document", async () => {
    expect((await dbA.outgoingLine.findMany()).map((l) => l.itemId)).toEqual([ids.itemA]);
    const grouped = await dbA.outgoingLine.groupBy({ by: ["itemId"], _sum: { quantity: true } });
    expect(grouped.map((x) => x.itemId)).toEqual([ids.itemA]);
    // an extra filter the caller adds must not replace the business filter
    expect(await dbA.outgoingLine.findMany({ where: { outgoing: { id: ids.outB } } })).toEqual([]);
    expect(await dbA.outgoingLine.deleteMany()).toEqual({ count: 1 });
    expect(await raw.outgoingLine.count({ where: { outgoing: { businessId: B } } })).toBe(1);
  });

  it("cannot change or delete another business's row", async () => {
    await expect(dbA.item.update({ where: { id: ids.itemB }, data: { name: "hacked" } })).rejects.toThrow();
    await expect(dbA.party.delete({ where: { id: ids.partyB } })).rejects.toThrow();
    expect((await dbA.item.updateMany({ where: { id: ids.itemB }, data: { name: "hacked" } })).count).toBe(0);
    expect((await dbA.party.deleteMany({ where: { id: ids.partyB } })).count).toBe(0);
    expect((await raw.item.findUnique({ where: { id: ids.itemB } }))?.name).toBe("Shared name");
    expect(await raw.party.count({ where: { id: ids.partyB } })).toBe(1);
  });

  it("deleteMany with no filter only touches the business's own rows", async () => {
    const extra = await dbA.option.create({ data: { kind: "UNIT", name: "temp" } });
    expect(extra.businessId).toBe(A);
    expect((await dbA.option.deleteMany()).count).toBe(2);
    expect(await dbB.option.count()).toBe(1);
    await dbA.option.create({ data: { kind: "UNIT", name: "A unit" } });
  });

  it("new rows always get the current business, whatever the caller says", async () => {
    const forged = await dbA.item.create({ data: { name: "forged", unit: "Pcs", businessId: B } });
    expect(forged.businessId).toBe(A);
    const many = await dbA.party.createManyAndReturn({ data: [{ type: "CLIENT", name: "m1", businessId: B }, { type: "CLIENT", name: "m2" }] });
    expect(many.every((p) => p.businessId === A)).toBe(true);
    await dbA.item.createMany({ data: [{ name: "c1", unit: "Pcs", businessId: B }] });
    expect(await raw.item.count({ where: { name: "c1", businessId: B } })).toBe(0);
  });

  it("an upsert cannot overwrite another business's row", async () => {
    const r = await dbA.item.upsert({ where: { id: ids.itemB }, update: { name: "hacked" }, create: { name: "upsert-created", unit: "Pcs" } });
    expect(r.businessId).toBe(A);
    expect(r.name).toBe("upsert-created");
    expect((await raw.item.findUnique({ where: { id: ids.itemB } }))?.name).toBe("Shared name");
  });

  it("transactions are scoped too", async () => {
    const seen = await dbA.$transaction(async (tx) => {
      const made = await tx.party.create({ data: { type: "SUPPLIER", name: "tx party" } });
      return { made, rows: await tx.party.findMany() };
    });
    expect(seen.made.businessId).toBe(A);
    expect(seen.rows.every((p) => p.businessId === A)).toBe(true);
    expect(await dbB.party.findMany({ where: { name: "tx party" } })).toEqual([]);
  });

  it("settings are per business", async () => {
    expect((await dbA.setting.findFirst({ where: { key: "businessName" } }))?.value).toBe("A Ltd");
    expect((await dbB.setting.findFirst({ where: { key: "businessName" } }))?.value).toBe("B Ltd");
  });

  it("with no business selected every business query fails instead of returning everything", async () => {
    const none = scopeTo(raw, async () => {
      throw new NoBusinessError();
    });
    await expect(none.item.findMany()).rejects.toThrow(NoBusinessError);
    await expect(none.party.create({ data: { type: "CLIENT", name: "x" } })).rejects.toThrow(NoBusinessError);
    await expect(none.outgoingLine.findMany()).rejects.toThrow(NoBusinessError);
    await expect(none.auditLog.deleteMany()).rejects.toThrow(NoBusinessError);
    // logins and organisations are not business data, so they still work
    expect(await none.organization.count({ where: { id: orgId } })).toBe(1);
  });

  it("when the plan has ended, reads work but every change is refused", async () => {
    const ro = scopeTo(raw, async () => A, async () => false);
    expect(await ro.item.count()).toBeGreaterThan(0);
    await expect(ro.item.create({ data: { name: "x", unit: "Kg" } })).rejects.toBeInstanceOf(ReadOnlyError);
    await expect(ro.item.updateMany({ data: { unit: "Pcs" } })).rejects.toBeInstanceOf(ReadOnlyError);
    await expect(ro.party.deleteMany()).rejects.toBeInstanceOf(ReadOnlyError);
    await expect(ro.outgoing.update({ where: { id: ids.outA }, data: { note: "x" } })).rejects.toBeInstanceOf(ReadOnlyError);
    await expect(ro.outgoingLine.deleteMany()).rejects.toBeInstanceOf(ReadOnlyError);
    await expect(ro.$transaction(async (tx) => tx.option.create({ data: { kind: "UNIT", name: "nope" } }))).rejects.toBeInstanceOf(ReadOnlyError);
    expect(await ro.item.count()).toBeGreaterThan(0);
  });

  it("a business login can only point to its own business", async () => {
    const bad = await raw.user.findMany({ where: { businessId: { in: [A, B] }, orgId: { not: orgId } } });
    expect(bad).toEqual([]);
  });
});

describe.skipIf(!url)("an admin can only open businesses of their own organisation", () => {
  const raw = new PrismaClient({ adapter: new PrismaPg({ connectionString: dbUrl(url) }) });
  const tag = `org-${Date.now()}`;
  const made: { orgs: number[] } = { orgs: [] };
  let mine = 0;
  let mineOff = 0;
  let theirs = 0;
  let orgMine = 0;

  beforeAll(async () => {
    const o1 = await raw.organization.create({ data: { name: `${tag} one`, businessLimit: 3 } });
    const o2 = await raw.organization.create({ data: { name: `${tag} two`, businessLimit: 3 } });
    made.orgs.push(o1.id, o2.id);
    orgMine = o1.id;
    mine = (await raw.business.create({ data: { orgId: o1.id, name: "mine" } })).id;
    mineOff = (await raw.business.create({ data: { orgId: o1.id, name: "mine off", active: false } })).id;
    theirs = (await raw.business.create({ data: { orgId: o2.id, name: "theirs" } })).id;
  });
  afterAll(async () => {
    await raw.business.deleteMany({ where: { orgId: { in: made.orgs } } });
    await raw.organization.deleteMany({ where: { id: { in: made.orgs } } });
    await raw.$disconnect();
  });

  it("finds its own active business", async () => {
    const { ownBusiness } = await import("../../src/lib/org");
    expect((await ownBusiness(orgMine, mine))?.id).toBe(mine);
  });

  it("refuses another organisation's business, a switched-off one, and junk ids", async () => {
    const { ownBusiness } = await import("../../src/lib/org");
    expect(await ownBusiness(orgMine, theirs)).toBeNull();
    expect(await ownBusiness(orgMine, mineOff)).toBeNull();
    for (const bad of [0, -1, 1.5, Number.NaN, 2_000_000_000]) expect(await ownBusiness(orgMine, bad)).toBeNull();
  });
});
