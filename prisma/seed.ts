import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { hashPassword } from "../src/lib/password";
import { lineAmount, sumAmounts, fromPaise, toPaise } from "../src/lib/money";
import { DEFAULT_WHATSAPP_TEMPLATE } from "../src/lib/whatsapp";
import { addDays, todayDate, utc } from "../src/lib/dates";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const db = new PrismaClient({ adapter });

// deterministic pseudo-random generator (seed 42)
let seedState = 42;
function next(): number {
  seedState = (seedState * 16807) % 2147483647;
  return seedState;
}
function rand(): number {
  return (next() - 1) / 2147483646;
}
function between(lo: number, hi: number): number {
  return lo + rand() * (hi - lo);
}
function int(lo: number, hi: number): number {
  return Math.floor(between(lo, hi + 1));
}
function pick<T>(arr: T[]): T {
  return arr[int(0, arr.length - 1)];
}
function chance(p: number): boolean {
  return rand() < p;
}
function digits(n: number): string {
  let s = "";
  for (let i = 0; i < n; i++) s += int(0, 9);
  return s;
}

const UNITS = ["Pcs", "Mtr", "Kg", "Bag", "Box", "Roll"];
const OPTIONS: Record<string, string[]> = {
  UNIT: UNITS,
  PLACE: ["Surat", "Navsari", "Bharuch", "Vapi", "Bhilwara", "Jodhpur", "Bhiwandi", "Nashik"],
  INCOMING_TYPE: ["Purchase", "Stock transfer"],
  OUTGOING_TYPE: ["Sale / delivery", "Sample"],
  EXPENSE_CATEGORY: [
    "Fuel",
    "Loading / unloading",
    "Godown rent",
    "Electricity",
    "Tea & refreshments",
    "Maintenance",
    "Office",
    "Miscellaneous",
  ],
  PAYMENT_MODE: ["Cash", "Online / UPI", "Bank transfer", "Cheque"],
  PAYMENT_TERM: ["Immediate", "Daily", "Monthly", "Partial / credit"],
  STATE: ["Rajasthan", "Maharashtra", "Gujarat", "Madhya Pradesh"],
};

const ITEMS = [
  { name: "Grey Fabric", unit: "Mtr", buy: 42, sell: 69, low: 1500, lo: 800, hi: 2500, supplier: 0 },
  { name: "Cotton Yarn", unit: "Kg", buy: 210, sell: 345, low: 200, lo: 100, hi: 400, supplier: 1 },
  { name: "Polyester Saree", unit: "Pcs", buy: 380, sell: 625, low: 80, lo: 50, hi: 200, supplier: 2 },
  { name: "Dress Material", unit: "Pcs", buy: 290, sell: 480, low: 60, lo: 40, hi: 160, supplier: 0 },
  { name: "Packing Cartons", unit: "Box", buy: 35, sell: 58, low: 100, lo: 100, hi: 400, supplier: 3 },
];

const SUPPLIERS = [
  { name: "Shree Ram Textiles", city: "Bhilwara", state: "Rajasthan", opening: 25000, phone: "9414100001", prefix: "RJ" },
  { name: "Marwar Yarn Traders", city: "Jodhpur", state: "Rajasthan", opening: 0, phone: "9414100002", prefix: "RJ" },
  { name: "Mahalaxmi Mills", city: "Bhiwandi", state: "Maharashtra", opening: 0, phone: "9822100003", prefix: "MH" },
  { name: "Sai Packaging Co.", city: "Nashik", state: "Maharashtra", opening: 0, phone: "9822100004", prefix: "MH" },
];

const CLIENTS = [
  "Patel Fashion House",
  "Krishna Saree Center",
  "Jay Ambe Garments",
  "New Ring Road Traders",
  "Om Sai Collection",
  "Laxmi Creations",
  "Varachha Textile Hub",
  "Radhe Enterprise",
];

const STAFF = [
  { name: "Ramesh Yadav", role: "Godown manager", wageType: "MONTHLY", wage: 22000 },
  { name: "Suresh Patil", role: "Driver", wageType: "MONTHLY", wage: 16000 },
  { name: "Mukesh Kumar", role: "Loader", wageType: "DAILY", wage: 600 },
  { name: "Anil Rathod", role: "Loader", wageType: "DAILY", wage: 600 },
  { name: "Priya Shah", role: "Accountant", wageType: "MONTHLY", wage: 18000 },
];

const BANKS = ["SBI", "HDFC Bank", "Bank of Baroda", "ICICI Bank", "Kotak Bank"];

async function wipe() {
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
  await db.loginAttempt.deleteMany();
}

async function main() {
  // The seed deletes all business data. Refuse to run it on a remote database unless it is explicitly confirmed.
  const url = process.env.DATABASE_URL ?? "";
  const local = /@(localhost|127.0.0.1)[:/]/.test(url);
  if (!local && process.env.CONFIRM_SEED !== "yes") {
    console.log("Refusing to seed a remote database: this DELETES all entries, parties, items and lists.");
    console.log("If that is really what you want, run it again with CONFIRM_SEED=yes");
    return;
  }
  await wipe();

  // ---- users
  if ((await db.user.count()) === 0) {
    const ownerPw = process.env.SEED_OWNER_PASSWORD ?? "owner@1234";
    const staffPw = process.env.SEED_STAFF_PASSWORD ?? "staff@1234";
    await db.user.create({
      data: { username: "owner", name: "Business Owner", role: "OWNER", passwordHash: await hashPassword(ownerPw) },
    });
    await db.user.create({
      data: { username: "staff", name: "Godown Staff", role: "STAFF", passwordHash: await hashPassword(staffPw) },
    });
    console.log(`Created users: owner / ${ownerPw}   staff / ${staffPw}`);
  }
  const users = await db.user.findMany({ where: { active: true } });
  const anyUser = () => pick(users).id;

  // ---- options
  const optId: Record<string, Record<string, number>> = {};
  for (const [kind, names] of Object.entries(OPTIONS)) {
    optId[kind] = {};
    let order = 0;
    for (const name of names) {
      const o = await db.option.create({ data: { kind, name, sortOrder: ++order } });
      optId[kind][name] = o.id;
    }
  }
  const mode = (n: string) => optId.PAYMENT_MODE[n];
  const term = (n: string) => optId.PAYMENT_TERM[n];
  const cat = (n: string) => optId.EXPENSE_CATEGORY[n];

  // ---- dates
  const today = todayDate();
  const start = utc(today.getUTCFullYear(), today.getUTCMonth() - 11, 1);
  const openingDate = utc(start.getUTCFullYear(), start.getUTCMonth() - 20, 1);
  const partyCreated = utc(start.getUTCFullYear(), start.getUTCMonth() - 1, 1);
  const staffJoined = utc(today.getUTCFullYear(), today.getUTCMonth() - 24, 1);

  // ---- items
  const TRUCKS = [
    ["GJ-05-BX-4521", "Ramesh Yadav"],
    ["GJ-05-BZ-7788", "Suresh Patil"],
    ["RJ-06-GA-3345", "Bhanwar Singh"],
    ["MH-04-KD-9012", "Ganesh More"],
    ["GJ-19-AT-2210", "Imran Shaikh"],
  ];
  const tripTruck = () => {
    const [truckNo, driverName] = pick(TRUCKS);
    return { truckNo, driverName };
  };

  const itemRows: { id: number; def: (typeof ITEMS)[number]; stock: number; soldSince: number }[] = [];
  for (const it of ITEMS) {
    const row = await db.item.create({
      data: { name: it.name, unit: it.unit, defaultRate: it.sell, purchaseRate: it.buy, lowStockLevel: it.low },
    });
    itemRows.push({ id: row.id, def: it, stock: 0, soldSince: 0 });
  }

  // ---- parties
  const suppliers: { id: number; def: (typeof SUPPLIERS)[number]; owed: number }[] = [];
  for (const s of SUPPLIERS) {
    const p = await db.party.create({
      data: {
        type: "SUPPLIER",
        name: s.name,
        phone: s.phone,
        city: s.city,
        state: s.state,
        address: `${s.city}, ${s.state}`,
        openingBalance: s.opening,
        creditDays: 30,
        createdAt: partyCreated,
      },
    });
    suppliers.push({ id: p.id, def: s, owed: s.opening });
  }
  const clients: { id: number; name: string; owed: number; lastChallan: string | null }[] = [];
  for (let i = 0; i < CLIENTS.length; i++) {
    const opening = i % 3 === 2 ? 15000 : 0;
    const p = await db.party.create({
      data: {
        type: "CLIENT",
        name: CLIENTS[i],
        phone: `97${digits(8)}`,
        city: "Surat",
        state: "Gujarat",
        address: `Shop ${int(1, 90)}, Surat`,
        openingBalance: opening,
        creditDays: [15, 30, 45][i % 3],
        createdAt: partyCreated,
      },
    });
    clients.push({ id: p.id, name: CLIENTS[i], owed: opening, lastChallan: null });
  }

  // ---- staff
  const staffRows: { id: number; def: (typeof STAFF)[number] }[] = [];
  for (const s of STAFF) {
    const row = await db.staff.create({
      data: {
        name: s.name,
        phone: `98${digits(8)}`,
        role: s.role,
        wageType: s.wageType,
        wageAmount: s.wage,
        joinDate: staffJoined,
      },
    });
    staffRows.push({ id: row.id, def: s });
  }

  // ---- helpers to create documents
  let billSeq = 1000;
  let challanSeq = 10000;
  const chequePayments: { id: number; date: Date; direction: string }[] = [];
  let paymentCount = 0;
  let incomingCount = 0;
  let outgoingCount = 0;
  let expenseCount = 0;
  let staffPayCount = 0;
  let returnCount = 0;
  let adjustCount = 0;

  async function purchase(
    date: Date,
    supplierIdx: number,
    lines: { itemIdx: number; qty: number; rate: number }[],
    opts: { freight?: number; bill?: string; type?: string; from?: string; to?: string },
  ) {
    const built = lines.map((l) => ({
      itemId: itemRows[l.itemIdx].id,
      quantity: String(l.qty),
      rate: String(l.rate),
      amount: lineAmount(l.qty, l.rate),
    }));
    const amount = sumAmounts(built.map((b) => b.amount));
    const freight = opts.freight ?? 0;
    await db.incoming.create({
      data: {
        date,
        partyId: suppliers[supplierIdx].id,
        typeId: optId.INCOMING_TYPE[opts.type ?? "Purchase"],
        amount,
        freight,
        ...tripTruck(),
        fromPlace: opts.from ?? suppliers[supplierIdx].def.city,
        toPlace: opts.to ?? "Surat",
        billNo: opts.bill ?? `B-${++billSeq}`,
        createdById: anyUser(),
        lines: { create: built },
      },
    });
    incomingCount++;
    suppliers[supplierIdx].owed += Number(amount) + freight;
    for (const l of lines) itemRows[l.itemIdx].stock += l.qty;
    return Number(amount) + freight;
  }

  async function pay(data: {
    date: Date;
    direction: "IN" | "OUT";
    partyId: number;
    amount: number;
    modeName: string;
    termName: string;
    reference?: string | null;
  }) {
    const isCheque = data.modeName === "Cheque";
    const row = await db.payment.create({
      data: {
        date: data.date,
        direction: data.direction,
        partyId: data.partyId,
        amount: String(data.amount),
        modeId: mode(data.modeName),
        termId: term(data.termName),
        reference: isCheque ? null : (data.reference ?? null),
        chequeNo: isCheque ? digits(6) : null,
        chequeDate: isCheque ? data.date : null,
        bankName: isCheque ? pick(BANKS) : null,
        chequeStatus: isCheque ? "PENDING" : "",
        createdById: anyUser(),
      },
    });
    paymentCount++;
    if (isCheque) chequePayments.push({ id: row.id, date: data.date, direction: data.direction });
  }

  // ---- opening stock (20 months before the period), one bill per supplier, paid the same day
  {
    const bySupplier = new Map<number, { itemIdx: number; qty: number; rate: number }[]>();
    ITEMS.forEach((it, idx) => {
      const arr = bySupplier.get(it.supplier) ?? [];
      arr.push({ itemIdx: idx, qty: it.hi * 4, rate: it.buy });
      bySupplier.set(it.supplier, arr);
    });
    for (const [sIdx, lines] of bySupplier) {
      const total = await purchase(openingDate, sIdx, lines, { freight: 0, type: "Purchase" });
      await pay({
        date: openingDate,
        direction: "OUT",
        partyId: suppliers[sIdx].id,
        amount: total,
        modeName: "Bank transfer",
        termName: "Immediate",
        reference: "Opening stock",
      });
      suppliers[sIdx].owed -= total;
    }
  }

  // ---- main simulation
  const REASONS_CLIENT = ["Damaged in transit", "Wrong colour", "Excess quantity", "Quality issue"];
  const REASONS_SUPPLIER = ["Defective lot", "Short width", "Colour mismatch"];
  const ADJ = [
    { reason: "DAMAGE", note: "Water damage in godown" },
    { reason: "DAMAGE", note: "Water damage in godown" },
    { reason: "SHORTAGE", note: "Short in bundle count" },
    { reason: "EXCESS", note: "Extra pieces found in stock check" },
  ];
  const monthsDone = new Set<string>();

  for (let d = new Date(start); d.getTime() <= today.getTime(); d = addDays(d, 1)) {
    const dow = d.getUTCDay();
    if (dow === 0) continue; // Sundays closed
    const monthKey = `${d.getUTCFullYear()}-${d.getUTCMonth()}`;
    const isFirstWorkingDay = !monthsDone.has(monthKey);
    monthsDone.add(monthKey);

    // Monday restock
    if (dow === 1) {
      const bySupplier = new Map<number, { itemIdx: number; qty: number; rate: number }[]>();
      itemRows.forEach((row, idx) => {
        if (row.soldSince <= 0) return;
        const qty = Math.max(1, Math.round(row.soldSince * between(0.92, 1.0)));
        const rate = row.def.buy;
        const arr = bySupplier.get(row.def.supplier) ?? [];
        arr.push({ itemIdx: idx, qty, rate });
        bySupplier.set(row.def.supplier, arr);
        row.soldSince = 0;
      });
      for (const [sIdx, lines] of bySupplier) {
        await purchase(d, sIdx, lines, {
          freight: int(10, 30) * 100,
        });
      }
    }

    // deliveries
    const deliveries = int(1, 2);
    for (let k = 0; k < deliveries; k++) {
      const client = pick(clients);
      const count = int(1, 3);
      const chosen = new Set<number>();
      const lines: { itemIdx: number; qty: number; rate: number }[] = [];
      for (let j = 0; j < count; j++) {
        const idx = int(0, itemRows.length - 1);
        if (chosen.has(idx)) continue;
        chosen.add(idx);
        const row = itemRows[idx];
        let qty = Math.max(1, Math.round((between(row.def.lo, row.def.hi) / 3.5)));
        qty = Math.min(qty, Math.floor(row.stock));
        if (qty <= 0) continue;
        lines.push({ itemIdx: idx, qty, rate: row.def.sell });
      }
      if (!lines.length) continue;
      const built = lines.map((l) => ({
        itemId: itemRows[l.itemIdx].id,
        quantity: String(l.qty),
        rate: String(l.rate),
        amount: lineAmount(l.qty, l.rate),
      }));
      const amount = sumAmounts(built.map((b) => b.amount));
      const challan = `CH-${++challanSeq}`;
      await db.outgoing.create({
        data: {
          date: d,
          partyId: client.id,
          typeId: optId.OUTGOING_TYPE["Sale / delivery"],
          amount,
          challanNo: challan,
          ...tripTruck(),
          fromPlace: "Surat",
          toPlace: pick(["Surat", "Surat", "Navsari", "Bharuch", "Vapi"]),
          status: chance(0.05) ? "PENDING" : "DELIVERED",
          createdById: anyUser(),
          lines: { create: built },
        },
      });
      outgoingCount++;
      client.owed += Number(amount);
      client.lastChallan = challan;
      for (const l of lines) {
        itemRows[l.itemIdx].stock -= l.qty;
        itemRows[l.itemIdx].soldSince += l.qty;
      }
    }

    // client returns (~5%)
    if (chance(0.05)) {
      const client = pick(clients);
      const idx = int(0, itemRows.length - 1);
      const row = itemRows[idx];
      const qty = Math.max(1, Math.round(row.def.lo / 40));
      const rate = row.def.sell;
      const amt = lineAmount(qty, rate);
      await db.returnDoc.create({
        data: {
          date: d,
          direction: "FROM_CLIENT",
          partyId: client.id,
          amount: amt,
          reference: client.lastChallan,
          reason: pick(REASONS_CLIENT),
          createdById: anyUser(),
          lines: { create: [{ itemId: row.id, quantity: String(qty), rate: String(rate), amount: amt }] },
        },
      });
      returnCount++;
      row.stock += qty;
      client.owed -= Number(amt);
    }

    // supplier returns (~2%)
    if (chance(0.02)) {
      const sIdx = int(0, suppliers.length - 1);
      const candidates = itemRows.map((r, i) => ({ r, i })).filter((x) => x.r.def.supplier === sIdx);
      if (candidates.length) {
        const { r: row } = pick(candidates);
        const qty = Math.min(Math.max(1, Math.round(row.def.lo / 40)), Math.floor(row.stock));
        if (qty > 0) {
          const rate = row.def.buy;
          const amt = lineAmount(qty, rate);
          await db.returnDoc.create({
            data: {
              date: d,
              direction: "TO_SUPPLIER",
              partyId: suppliers[sIdx].id,
              amount: amt,
              reference: `B-${billSeq}`,
              reason: pick(REASONS_SUPPLIER),
              createdById: anyUser(),
              lines: { create: [{ itemId: row.id, quantity: String(qty), rate: String(rate), amount: amt }] },
            },
          });
          returnCount++;
          row.stock -= qty;
          suppliers[sIdx].owed -= Number(amt);
        }
      }
    }

    // stock adjustments (~4%)
    if (chance(0.04)) {
      const a = pick(ADJ);
      const row = pick(itemRows);
      const base = row.def.unit === "Mtr" ? int(5, 25) : int(1, 6);
      const signed = a.reason === "EXCESS" ? base : -Math.min(base, Math.max(0, Math.floor(row.stock)));
      if (signed !== 0) {
        await db.stockAdjustment.create({
          data: {
            date: d,
            itemId: row.id,
            quantity: String(signed),
            reason: a.reason,
            note: a.note,
            createdById: anyUser(),
          },
        });
        adjustCount++;
        row.stock += signed;
      }
    }

    // client payments (~75% of days)
    if (chance(0.75)) {
      const owing = clients.filter((c) => c.owed > 500);
      if (owing.length) {
        const client = pick(owing);
        // one client is a slow payer so the ageing report has something overdue to show
        if (client === clients[1] && !chance(0.1)) {
          client.owed += 0;
        } else {
        let amt = Math.round((client.owed * between(0.3, 0.8)) / 100) * 100;
        amt = Math.max(100, Math.min(amt, Math.floor(client.owed)));
        const modeName = pick(["Cash", "Online / UPI", "Bank transfer", "Cheque"]);
        const termName =
          d.getUTCDate() <= 5 ? "Monthly" : pick(["Immediate", "Daily", "Partial / credit"]);
        await pay({
          date: d,
          direction: "IN",
          partyId: client.id,
          amount: amt,
          modeName,
          termName,
          reference: chance(0.5) && modeName !== "Cash" ? `UTR${digits(10)}` : null,
        });
        client.owed -= amt;
        }
      }
    }

    // supplier payments on Saturdays
    if (dow === 6) {
      for (const s of suppliers) {
        if (s.owed > 5000 && chance(0.7)) {
          let amt = Math.round((s.owed * between(0.5, 0.9)) / 1000) * 1000;
          amt = Math.max(1000, Math.min(amt, Math.floor(s.owed)));
          const modeName = pick(["Online / UPI", "Bank transfer", "Cheque"]);
          await pay({
            date: d,
            direction: "OUT",
            partyId: s.id,
            amount: amt,
            modeName,
            termName: "Partial / credit",
            reference: modeName !== "Cheque" ? `UTR${digits(10)}` : null,
          });
          s.owed -= amt;
        }
      }
    }

    // daily expenses
    const expense = async (category: string, amount: number, modeName: string, paidTo: string, note?: string) => {
      await db.expense.create({
        data: {
          date: d,
          categoryId: cat(category),
          amount: String(amount),
          modeId: mode(modeName),
          paidTo,
          note: note ?? null,
          createdById: anyUser(),
        },
      });
      expenseCount++;
    };
    await expense("Tea & refreshments", int(80, 250), "Cash", "Tea stall");
    if (chance(0.6)) await expense("Fuel", int(8, 30) * 100, pick(["Cash", "Online / UPI"]), "Petrol pump");
    if (chance(0.35)) await expense("Loading / unloading", int(5, 20) * 100, "Cash", "Hamali", "Hamali");
    if (chance(0.03)) await expense("Maintenance", int(5, 30) * 100, "Cash", "Local mechanic", "Godown repair");
    if (chance(0.03)) await expense("Office", int(2, 15) * 100, "Cash", "Stationery shop", "Stationery");
    if (chance(0.03)) await expense("Miscellaneous", int(2, 10) * 100, "Cash", "Local vendor");

    // monthly items on the first working day
    if (isFirstWorkingDay) {
      await expense("Godown rent", 35000, "Bank transfer", "Landlord", "Monthly rent");
      await expense("Electricity", int(40, 70) * 100, "Online / UPI", "DGVCL", "Electricity bill");
      for (const s of staffRows) {
        const isDaily = s.def.wageType === "DAILY";
        await db.staffPayment.create({
          data: {
            date: d,
            staffId: s.id,
            kind: isDaily ? "WAGE" : "SALARY",
            amount: String(isDaily ? s.def.wage * 26 : s.def.wage),
            modeId: mode(pick(["Cash", "Bank transfer"])),
            createdById: anyUser(),
          },
        });
        staffPayCount++;
        if (chance(0.25)) {
          await db.staffPayment.create({
            data: {
              date: d,
              staffId: s.id,
              kind: "ADVANCE",
              amount: String(int(5, 30) * 100),
              modeId: mode("Cash"),
              note: "Advance",
              createdById: anyUser(),
            },
          });
          staffPayCount++;
        }
      }
    }
  }

  // ---- cheque statuses
  chequePayments.sort((a, b) => a.date.getTime() - b.date.getTime() || a.id - b.id);
  const newestIds = new Set(chequePayments.slice(-2).map((c) => c.id));
  const recentCut = addDays(today, -12);
  const pendingIds = new Set<number>(newestIds);
  for (const c of chequePayments) if (c.date.getTime() >= recentCut.getTime()) pendingIds.add(c.id);
  const bounceCandidates = chequePayments.filter((c) => c.direction === "IN" && !pendingIds.has(c.id));
  const bouncedIds = new Set(bounceCandidates.slice(0, 2).map((c) => c.id));
  // make sure there is at least one pending, one bounced and several cleared even in small data sets
  for (const c of chequePayments) {
    const status = pendingIds.has(c.id) ? "PENDING" : bouncedIds.has(c.id) ? "BOUNCED" : "CLEARED";
    await db.payment.update({ where: { id: c.id }, data: { chequeStatus: status } });
  }

  // ---- business settings (do not overwrite existing values)
  const settings: Record<string, string> = {
    businessName: "Shree Laxmi Trading Co.",
    address: "Shop 12, Textile Market, Ring Road, Surat, Gujarat 395002",
    phone: "+91 98250 00000",
    email: "accounts@example.com",
    gstin: "",
    invoiceFooter: "Goods once sold will not be taken back. Subject to Surat jurisdiction.",
    whatsappTemplate: DEFAULT_WHATSAPP_TEMPLATE,
  };
  for (const [key, value] of Object.entries(settings)) {
    await db.setting.upsert({ where: { key }, update: {}, create: { key, value } });
  }

  const chequeCount = chequePayments.length;
  console.log("Seed finished:");
  console.log(`  incoming (purchase bills): ${incomingCount}`);
  console.log(`  outgoing (deliveries):     ${outgoingCount}`);
  console.log(`  payments:                  ${paymentCount} (cheques: ${chequeCount})`);
  console.log(`  expenses:                  ${expenseCount}`);
  console.log(`  staff payments:            ${staffPayCount}`);
  console.log(`  returns:                   ${returnCount}`);
  console.log(`  stock adjustments:         ${adjustCount}`);
  void fromPaise;
  void toPaise;
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.$disconnect();
  });
