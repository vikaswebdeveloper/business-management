import type { PrismaClient } from "../generated/prisma/client";
import { hashPassword } from "./password";
import { fromPaise, toPaise } from "./money";
import { addDays, todayDate, utc } from "./dates";
import { provisionBusiness, type BusinessKind } from "./provision";
import { scopeTo } from "./tenant";
import { GST_STATES, financialYear, formatInvoiceNo, gstinCheckDigit, taxBill, type TaxLineInput } from "./gst";

// Sample data: the seed (tests and local use), the account set-up script and the weekly demo refresh all use it.
// Every function takes the plain database client (no business filter) as its first argument.

// deterministic pseudo-random generator (seed 42); seedBusiness starts it again so every run gives the same data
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

const BANKS = ["SBI", "HDFC Bank", "Bank of Baroda", "ICICI Bank", "Kotak Bank"];

type ItemDef = { name: string; unit: string; buy: number; sell: number; low: number; lo: number; hi: number; supplier: number; hsn: string; gst: number };
type SupplierDef = { name: string; city: string; state: string; opening: number; phone: string; prefix: string };
type StaffDef = { name: string; role: string; wageType: string; wage: number };
export type Cfg = {
  type: BusinessKind;
  name: string;
  months: number;
  items: ItemDef[];
  suppliers: SupplierDef[];
  clients: string[];
  staff: StaffDef[];
  trucks: string[][] | null;
  settings: Record<string, string>;
  /** PAN of the business; its GSTIN is made from it (state 24, Gujarat) */
  pan: string;
  logins?: { owner: [string, string, string]; staff: [string, string, string] }; // [username, name, password]
};

export const TRANSPORT: Cfg = {
  type: "TRANSPORT",
  name: "Shree Laxmi Trading Co.",
  months: 12,
  items: [
    { name: "Grey Fabric", unit: "Mtr", buy: 42, sell: 69, low: 1500, lo: 800, hi: 2500, supplier: 0, hsn: "5208", gst: 5 },
    { name: "Cotton Yarn", unit: "Kg", buy: 210, sell: 345, low: 200, lo: 100, hi: 400, supplier: 1, hsn: "5205", gst: 5 },
    { name: "Polyester Saree", unit: "Pcs", buy: 380, sell: 625, low: 80, lo: 50, hi: 200, supplier: 2, hsn: "5407", gst: 5 },
    { name: "Dress Material", unit: "Pcs", buy: 290, sell: 480, low: 60, lo: 40, hi: 160, supplier: 0, hsn: "5208", gst: 5 },
    { name: "Packing Cartons", unit: "Box", buy: 35, sell: 58, low: 100, lo: 100, hi: 400, supplier: 3, hsn: "4819", gst: 18 },
  ],
  suppliers: [
    { name: "Shree Ram Textiles", city: "Bhilwara", state: "Rajasthan", opening: 25000, phone: "9414100001", prefix: "RJ" },
    { name: "Marwar Yarn Traders", city: "Jodhpur", state: "Rajasthan", opening: 0, phone: "9414100002", prefix: "RJ" },
    { name: "Mahalaxmi Mills", city: "Bhiwandi", state: "Maharashtra", opening: 0, phone: "9822100003", prefix: "MH" },
    { name: "Sai Packaging Co.", city: "Nashik", state: "Maharashtra", opening: 0, phone: "9822100004", prefix: "MH" },
  ],
  clients: [
    "Patel Fashion House",
    "Krishna Saree Center",
    "Jay Ambe Garments",
    "New Ring Road Traders",
    "Om Sai Collection",
    "Laxmi Creations",
    "Varachha Textile Hub",
    "Radhe Enterprise",
  ],
  staff: [
    { name: "Ramesh Yadav", role: "Godown manager", wageType: "MONTHLY", wage: 22000 },
    { name: "Suresh Patil", role: "Driver", wageType: "MONTHLY", wage: 16000 },
    { name: "Mukesh Kumar", role: "Loader", wageType: "DAILY", wage: 600 },
    { name: "Anil Rathod", role: "Loader", wageType: "DAILY", wage: 600 },
    { name: "Priya Shah", role: "Accountant", wageType: "MONTHLY", wage: 18000 },
  ],
  trucks: [
    ["GJ-05-BX-4521", "Ramesh Yadav"],
    ["GJ-05-BZ-7788", "Suresh Patil"],
    ["RJ-06-GA-3345", "Bhanwar Singh"],
    ["MH-04-KD-9012", "Ganesh More"],
    ["GJ-19-AT-2210", "Imran Shaikh"],
  ],
  pan: "AAKFS4821L",
  settings: {
    address: "Shop 12, Textile Market, Ring Road, Surat, Gujarat 395002",
    phone: "+91 98250 00000",
    email: "accounts@example.com",
    invoiceFooter: "Goods once sold will not be taken back. Subject to Surat jurisdiction.",
  },
  logins: {
    owner: ["owner", "Business Owner", process.env.SEED_OWNER_PASSWORD ?? "owner@1234"],
    staff: ["staff", "Godown Staff", process.env.SEED_STAFF_PASSWORD ?? "staff@1234"],
  },
};

export const SHOP: Cfg = {
  type: "SHOP",
  name: "Sai Kirana Store",
  months: 4,
  items: [
    { name: "Basmati Rice", unit: "Kg", buy: 78, sell: 96, low: 200, lo: 150, hi: 500, supplier: 0, hsn: "1006", gst: 5 },
    { name: "Sugar", unit: "Kg", buy: 38, sell: 46, low: 300, lo: 200, hi: 600, supplier: 0, hsn: "1701", gst: 5 },
    { name: "Cooking Oil", unit: "Litre", buy: 118, sell: 138, low: 100, lo: 80, hi: 300, supplier: 1, hsn: "1512", gst: 5 },
    { name: "Tea Powder", unit: "Kg", buy: 260, sell: 320, low: 40, lo: 30, hi: 120, supplier: 2, hsn: "0902", gst: 5 },
    { name: "Detergent", unit: "Pcs", buy: 22, sell: 30, low: 100, lo: 60, hi: 250, supplier: 2, hsn: "3402", gst: 18 },
  ],
  suppliers: [
    { name: "Gujarat Agro Traders", city: "Surat", state: "Gujarat", opening: 0, phone: "9825100011", prefix: "GJ" },
    { name: "Shree Oil Mills", city: "Rajkot", state: "Gujarat", opening: 0, phone: "9825100012", prefix: "GJ" },
    { name: "Hindustan Distributors", city: "Vadodara", state: "Gujarat", opening: 0, phone: "9825100013", prefix: "GJ" },
  ],
  clients: ["Ambika Provision Store", "Krishna Kirana", "Jalaram General Store", "Mahadev Tea Stall", "Sai Mess & Catering", "Om Mini Mart"],
  staff: [
    { name: "Kiran Desai", role: "Shop assistant", wageType: "MONTHLY", wage: 14000 },
    { name: "Raju Bhai", role: "Helper", wageType: "DAILY", wage: 500 },
  ],
  trucks: null,
  pan: "ABDPS7310K",
  settings: {
    address: "12, Station Road, Varachha, Surat, Gujarat 395006",
    phone: "+91 98250 11111",
    email: "store@example.com",
    invoiceFooter: "Thank you for shopping with us.",
  },
  logins: {
    owner: ["shopowner", "Shop Owner", process.env.SEED_SHOP_PASSWORD ?? "shop@12345"],
    staff: ["shopstaff", "Shop Staff", process.env.SEED_SHOP_PASSWORD ?? "shop@12345"],
  },
};

export const GENERAL: Cfg = {
  type: "GENERAL",
  name: "Demo Wholesale Co.",
  months: 6,
  items: [
    { name: "LED Bulb 9W", unit: "Pcs", buy: 48, sell: 75, low: 300, lo: 200, hi: 800, supplier: 0, hsn: "8539", gst: 12 },
    { name: "Copper Wire 1.5mm", unit: "Roll", buy: 1150, sell: 1490, low: 20, lo: 10, hi: 40, supplier: 1, hsn: "7408", gst: 18 },
    { name: "Ceiling Fan", unit: "Pcs", buy: 1450, sell: 1990, low: 15, lo: 10, hi: 40, supplier: 2, hsn: "8414", gst: 18 },
    { name: "Switch Board 6A", unit: "Pcs", buy: 32, sell: 55, low: 400, lo: 200, hi: 900, supplier: 0, hsn: "8537", gst: 18 },
    { name: "PVC Pipe 1 inch", unit: "Pcs", buy: 95, sell: 140, low: 150, lo: 100, hi: 400, supplier: 1, hsn: "3917", gst: 18 },
  ],
  suppliers: [
    { name: "Bright Lights Distributors", city: "Ahmedabad", state: "Gujarat", opening: 0, phone: "9825100021", prefix: "GJ" },
    { name: "Shakti Cables", city: "Vadodara", state: "Gujarat", opening: 0, phone: "9825100022", prefix: "GJ" },
    { name: "Airflow Appliances", city: "Mumbai", state: "Maharashtra", opening: 0, phone: "9822100023", prefix: "MH" },
  ],
  clients: ["Gupta Electricals", "Modern Hardware", "City Light House", "Shiv Electric Works", "Nirmal Builders", "Royal Interiors"],
  staff: [
    { name: "Vijay Mehta", role: "Store manager", wageType: "MONTHLY", wage: 20000 },
    { name: "Neha Joshi", role: "Accounts", wageType: "MONTHLY", wage: 16000 },
    { name: "Ravi Thakor", role: "Helper", wageType: "DAILY", wage: 550 },
  ],
  trucks: null,
  pan: "AAGCD5517M",
  settings: {
    address: "21, Industrial Estate, Udhna, Surat, Gujarat 394210",
    phone: "+91 98250 22222",
    email: "sales@example.com",
    invoiceFooter: "Thank you for your business.",
  },
};

/** A valid GSTIN (with its check digit) for a PAN in a state. */
export function sampleGstin(stateCode: string, pan: string, entity = "1"): string {
  const first14 = `${stateCode}${pan}${entity}Z`;
  return first14 + gstinCheckDigit(first14);
}

const STATE_CODE: Record<string, string> = Object.fromEntries(Object.entries(GST_STATES).map(([code, name]) => [name, code]));

/** A made-up but well-formed PAN from a name, so every sample party gets a stable GSTIN. */
function samplePan(name: string, i: number): string {
  const letters = name.toUpperCase().replace(/[^A-Z]/g, "").padEnd(3, "X");
  return `AA${letters.slice(0, 3)}${String(1000 + ((i * 7919) % 9000)).slice(0, 4)}${letters[0]}`;
}

/** Removes everything and starts the id counters again from 1, so every run gives the same ids. */
export async function wipe(raw: PrismaClient) {
  await raw.$executeRawUnsafe(
    [
      "TRUNCATE TABLE",
      ["Session", "LoginAttempt", "EmailToken", "EmailOutbox", "EmailLog", "PlanOrder", "Enquiry", "AuditLog", "StockAdjustment", "ReturnLine", "ReturnDoc", "StaffPayment", "Expense", "Payment", "OutgoingLine", "Outgoing", "IncomingLine", "Incoming", "Staff", "Party", "Item", "Option", "Setting", "User", "Business", "Organization"]
        .map((t) => `"${t}"`)
        .join(", "),
      "RESTART IDENTITY CASCADE",
    ].join(" "),
  );
}

/** Fills one business with sample data. Entries are credited to `enteredBy` (user ids), or else to the business's own logins. */
export async function seedBusiness(raw: PrismaClient, businessId: number, cfg: Cfg, enteredBy?: number[], quiet = false) {
  seedState = 42;
  // every query below is limited to this one business, exactly as in the app
  const db = scopeTo(raw, async () => businessId);
  const { items: ITEMS, suppliers: SUPPLIERS, clients: CLIENTS, staff: STAFF } = cfg;
  const TRUCKS = cfg.trucks;
  const tripTruck = (): { truckNo?: string; driverName?: string } => {
    if (!TRUCKS) return {};
    const [truckNo, driverName] = pick(TRUCKS);
    return { truckNo, driverName };
  };

  const users = enteredBy ?? (await raw.user.findMany({ where: { businessId, active: true } })).map((u) => u.id);
  if (users.length === 0) throw new Error(`No login to credit the entries of business ${businessId} to`);
  const anyUser = () => pick(users);

  // ---- lists and settings, the same way a new business gets them
  const ownGstin = sampleGstin("24", cfg.pan);
  await provisionBusiness(raw, {
    businessId,
    type: cfg.type,
    name: cfg.name,
    extra: { ...cfg.settings, gstin: ownGstin, gstScheme: "REGULAR", gstState: "24", legalName: cfg.name, pan: cfg.pan, invoicePrefix: "INV" },
  });
  const OWN_STATE = "24";
  const invoiceSeq = new Map<string, number>();
  const nextInvoice = (d: Date) => {
    const fy = financialYear(d);
    const n = (invoiceSeq.get(fy) ?? 0) + 1;
    invoiceSeq.set(fy, n);
    return formatInvoiceNo("INV", fy, n);
  };
  let creditNoteSeq = 0;
  let debitNoteSeq = 0;
  /** tax for the lines of one bill, and the line rows to save */
  const taxed = (lines: { itemIdx: number; qty: number; rate: number }[], sellerState: string, placeOfSupply: string) => {
    const input: TaxLineInput[] = lines.map((l) => ({ quantity: l.qty, rate: l.rate, gstRate: itemRows[l.itemIdx].def.gst }));
    const bill = taxBill(input, { scheme: "REGULAR", sellerState, placeOfSupply });
    const rows = lines.map((l, i) => {
      const t = bill.lines[i];
      return {
        itemId: itemRows[l.itemIdx].id,
        quantity: String(l.qty),
        rate: String(l.rate),
        amount: String(t.taxable),
        hsn: itemRows[l.itemIdx].def.hsn,
        gstRate: String(itemRows[l.itemIdx].def.gst),
        cgst: String(t.cgst),
        sgst: String(t.sgst),
        igst: String(t.igst),
      };
    });
    const head = {
      taxable: String(bill.taxable),
      cgst: String(bill.cgst),
      sgst: String(bill.sgst),
      igst: String(bill.igst),
      roundOff: String(bill.roundOff),
      placeOfSupply,
    };
    return { rows, head, total: bill.total };
  };
  const optId: Record<string, Record<string, number>> = {};
  for (const o of await db.option.findMany()) (optId[o.kind] ??= {})[o.name] = o.id;
  const mode = (n: string) => optId.PAYMENT_MODE[n];
  const term = (n: string) => optId.PAYMENT_TERM[n];
  // each business type starts with its own category names; fall back to the general ones
  const cat = (n: string) => optId.EXPENSE_CATEGORY[n] ?? optId.EXPENSE_CATEGORY[/rent$/i.test(n) ? "Rent" : "Miscellaneous"];

  // ---- dates
  const today = todayDate();
  const start = utc(today.getUTCFullYear(), today.getUTCMonth() - (cfg.months - 1), 1);
  const openingDate = utc(start.getUTCFullYear(), start.getUTCMonth() - 20, 1);
  const partyCreated = utc(start.getUTCFullYear(), start.getUTCMonth() - 1, 1);
  const staffJoined = utc(today.getUTCFullYear(), today.getUTCMonth() - 24, 1);

  // ---- items
  const itemRows: { id: number; def: (typeof ITEMS)[number]; stock: number; soldSince: number }[] = [];
  for (const it of ITEMS) {
    const row = await db.item.create({
      data: { name: it.name, unit: it.unit, defaultRate: it.sell, purchaseRate: it.buy, lowStockLevel: it.low, hsn: it.hsn, gstRate: it.gst },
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
        gstType: "REGULAR",
        gstin: sampleGstin(STATE_CODE[s.state] ?? "24", samplePan(s.name, suppliers.length + 1)),
        stateCode: STATE_CODE[s.state] ?? "24",
        openingBalance: s.opening,
        creditDays: 30,
        createdAt: partyCreated,
      },
    });
    suppliers.push({ id: p.id, def: s, owed: s.opening });
  }
  const clients: { id: number; name: string; owed: number; lastChallan: string | null; stateCode: string }[] = [];
  for (let i = 0; i < CLIENTS.length; i++) {
    const opening = i % 3 === 2 ? 15000 : 0;
    // most clients are registered businesses in Gujarat; the last one is in Maharashtra (IGST); every third is unregistered
    const outside = i === CLIENTS.length - 1;
    const registered = i % 3 !== 1;
    const stateCode = outside ? "27" : "24";
    const p = await db.party.create({
      data: {
        type: "CLIENT",
        name: CLIENTS[i],
        phone: `97${digits(8)}`,
        city: outside ? "Mumbai" : "Surat",
        state: outside ? "Maharashtra" : "Gujarat",
        gstType: registered ? "REGULAR" : "UNREGISTERED",
        gstin: registered ? sampleGstin(stateCode, samplePan(CLIENTS[i], i + 11)) : null,
        stateCode,
        address: `Shop ${int(1, 90)}, Surat`,
        openingBalance: opening,
        creditDays: [15, 30, 45][i % 3],
        createdAt: partyCreated,
      },
    });
    clients.push({ id: p.id, name: CLIENTS[i], owed: opening, lastChallan: null, stateCode });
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
    // the supplier's state supplies to ours: IGST from another state, CGST and SGST from Gujarat
    const t = taxed(lines, STATE_CODE[suppliers[supplierIdx].def.state] ?? OWN_STATE, OWN_STATE);
    const amount = String(t.total);
    const freight = opts.freight ?? 0;
    await db.incoming.create({
      data: {
        date,
        partyId: suppliers[supplierIdx].id,
        typeId: optId.INCOMING_TYPE[opts.type ?? "Purchase"] ?? optId.INCOMING_TYPE["Purchase"],
        amount,
        ...t.head,
        freight,
        ...tripTruck(),
        ...(TRUCKS ? { fromPlace: opts.from ?? suppliers[supplierIdx].def.city, toPlace: opts.to ?? "Surat" } : {}),
        billNo: opts.bill ?? `B-${++billSeq}`,
        createdById: anyUser(),
        lines: { create: t.rows },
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
      const t = taxed(lines, OWN_STATE, client.stateCode);
      const amount = String(t.total);
      const challan = `CH-${++challanSeq}`;
      await db.outgoing.create({
        data: {
          date: d,
          partyId: client.id,
          typeId: optId.OUTGOING_TYPE["Sale / delivery"] ?? optId.OUTGOING_TYPE["Sale"],
          amount,
          ...t.head,
          invoiceNo: nextInvoice(d),
          challanNo: challan,
          ...tripTruck(),
          ...(TRUCKS ? { fromPlace: "Surat", toPlace: pick(["Surat", "Surat", "Navsari", "Bharuch", "Vapi"]) } : {}),
          status: chance(0.05) ? "PENDING" : "DELIVERED",
          createdById: anyUser(),
          lines: { create: t.rows },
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
      const t = taxed([{ itemIdx: idx, qty, rate }], OWN_STATE, client.stateCode);
      const amt = String(t.total);
      await db.returnDoc.create({
        data: {
          date: d,
          direction: "FROM_CLIENT",
          partyId: client.id,
          amount: amt,
          ...t.head,
          noteNo: `CN-${String(++creditNoteSeq).padStart(4, "0")}`,
          reference: client.lastChallan,
          reason: pick(REASONS_CLIENT),
          createdById: anyUser(),
          lines: { create: t.rows },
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
        const { r: row, i: rowIdx } = pick(candidates);
        const qty = Math.min(Math.max(1, Math.round(row.def.lo / 40)), Math.floor(row.stock));
        if (qty > 0) {
          const rate = row.def.buy;
          const t = taxed([{ itemIdx: rowIdx, qty, rate }], STATE_CODE[suppliers[sIdx].def.state] ?? OWN_STATE, OWN_STATE);
          const amt = String(t.total);
          await db.returnDoc.create({
            data: {
              date: d,
              direction: "TO_SUPPLIER",
              partyId: suppliers[sIdx].id,
              amount: amt,
              ...t.head,
              noteNo: `DN-${String(++debitNoteSeq).padStart(4, "0")}`,
              reference: `B-${billSeq}`,
              reason: pick(REASONS_SUPPLIER),
              createdById: anyUser(),
              lines: { create: t.rows },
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
          taxable: String(amount),
          modeId: mode(modeName),
          paidTo,
          note: note ?? null,
          createdById: anyUser(),
        },
      });
      expenseCount++;
    };
    await expense("Tea & refreshments", int(80, 250), "Cash", "Tea stall");
    if (TRUCKS && chance(0.6)) await expense("Fuel", int(8, 30) * 100, pick(["Cash", "Online / UPI"]), "Petrol pump");
    if (TRUCKS && chance(0.35)) await expense("Loading / unloading", int(5, 20) * 100, "Cash", "Hamali", "Hamali");
    if (chance(0.03)) await expense("Maintenance", int(5, 30) * 100, "Cash", "Local mechanic", "Godown repair");
    if (chance(0.03)) await expense("Office", int(2, 15) * 100, "Cash", "Stationery shop", "Stationery");
    if (chance(0.03)) await expense("Miscellaneous", int(2, 10) * 100, "Cash", "Local vendor");

    // monthly items on the first working day
    if (isFirstWorkingDay) {
      await expense(TRUCKS ? "Godown rent" : "Shop rent", TRUCKS ? 35000 : 18000, "Bank transfer", "Landlord", "Monthly rent");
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

  const chequeCount = chequePayments.length;
  if (quiet) return;
  console.log(`Seeded ${cfg.name}:`);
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

export async function addUser(raw: PrismaClient, role: string, username: string, name: string, password: string, orgId: number | null, businessId: number | null) {
  return raw.user.create({ data: { username, name, role, orgId, businessId, passwordHash: await hashPassword(password) } });
}

/**
 * A believable payment history for a customer on the 5-business pack: two monthly payments, then the yearly pack.
 * Order ids start with "sample_" so they can never be mistaken for real Razorpay payments. Does nothing if the
 * customer already has payments. Sets the plan end to the end of the last payment.
 */
export async function samplePlanPayments(raw: PrismaClient, orgId: number, now = new Date()): Promise<number> {
  if (await raw.planOrder.count({ where: { orgId, status: "PAID" } })) return 0;
  const DAY = 86_400_000;
  const addMonths = (d: Date, n: number) => {
    const x = new Date(d.getTime());
    x.setUTCMonth(x.getUTCMonth() + n);
    return x;
  };
  const start = addMonths(now, -2);
  const steps: { code: string; amountPaise: number; months: number }[] = [
    { code: "S5M", amountPaise: 2_000_00, months: 1 },
    { code: "S5M", amountPaise: 2_000_00, months: 1 },
    { code: "S5Y", amountPaise: 20_000_00, months: 12 },
  ];
  let from = start;
  for (const [i, s] of steps.entries()) {
    const to = addMonths(from, s.months);
    const paidAt = new Date(from.getTime() - 2 * DAY); // paid a couple of days before the period starts
    await raw.planOrder.create({
      data: {
        orgId,
        planCode: s.code,
        amountPaise: s.amountPaise,
        status: "PAID",
        razorpayOrderId: `sample_order_${orgId}_${i + 1}`,
        razorpayPaymentId: `sample_pay_${orgId}_${i + 1}`,
        periodStart: from,
        periodEnd: to,
        createdAt: paidAt,
        paidAt,
      },
    });
    from = to;
  }
  await raw.organization.update({ where: { id: orgId }, data: { planCode: "S5Y", businessLimit: 5, paidUntil: from } });
  return steps.length;
}
