import "server-only";
import { cache } from "react";
import { db } from "@/lib/db";
import { notBounced } from "@/lib/filters";
import {
  addDays,
  daysBetween,
  monthLabel,
  monthsBetween,
  startOfMonth,
  todayDate,
  type DateRange,
} from "@/lib/dates";
import { ageBills, averageCosts, costOfSales, expenseCost, foldToOther, type AgeBuckets } from "@/lib/report-math";
import { DEFAULT_WHATSAPP_TEMPLATE } from "@/lib/whatsapp";
import { BUSINESS_KEYS } from "@/lib/constants";

export function num(v: unknown): number {
  if (v === null || v === undefined) return 0;
  const x = Number(v);
  return Number.isFinite(x) ? x : 0;
}

const dr = (r: DateRange) => ({ gte: r.from, lte: r.to });

// ------------------------------------------------------------------ settings

export type Business = Record<(typeof BUSINESS_KEYS)[number], string>;

/** The business details and GST settings, fetched once per request. */
export const getBusiness = cache(async (): Promise<Business> => {
  const rows = await db.setting.findMany();
  const m = new Map(rows.map((r) => [r.key, r.value]));
  const gstin = (m.get("gstin") ?? "").trim().toUpperCase();
  return {
    businessName: m.get("businessName") || "Business Manager",
    address: m.get("address") ?? "",
    phone: m.get("phone") ?? "",
    email: m.get("email") ?? "",
    gstin: gstin,
    // a business with a GSTIN is on the regular scheme unless it says otherwise
    gstScheme: m.get("gstScheme") || (gstin ? "REGULAR" : "UNREGISTERED"),
    gstState: m.get("gstState") || (gstin ? gstin.slice(0, 2) : ""),
    legalName: m.get("legalName") ?? "",
    pan: m.get("pan") || (gstin ? gstin.slice(2, 12) : ""),
    pincode: m.get("pincode") ?? "",
    invoicePrefix: m.get("invoicePrefix") || "INV",
    roundOff: m.get("roundOff") || "true",
    eInvoice: m.get("eInvoice") || "false",
    bankName: m.get("bankName") ?? "",
    bankAccount: m.get("bankAccount") ?? "",
    bankIfsc: m.get("bankIfsc") ?? "",
    invoiceFooter: m.get("invoiceFooter") ?? "",
    whatsappTemplate: m.get("whatsappTemplate") || DEFAULT_WHATSAPP_TEMPLATE,
  };
});

// ------------------------------------------------------------------ lookups

export type Opt = { id: number; name: string; active: boolean };

export function getOptions(kind: string, opts?: { includeInactive?: boolean; keepIds?: (number | null | undefined)[] }): Promise<Opt[]> {
  // every option of a kind is asked for by several parts of a page: fetch it once per request
  return opts?.includeInactive ? allOptions(kind) : fetchOptions(kind, opts);
}

async function fetchOptions(kind: string, opts?: { includeInactive?: boolean; keepIds?: (number | null | undefined)[] }): Promise<Opt[]> {
  const keep = (opts?.keepIds ?? []).filter((x): x is number => typeof x === "number");
  const rows = await db.option.findMany({
    where: opts?.includeInactive ? { kind } : { kind, OR: [{ active: true }, ...(keep.length ? [{ id: { in: keep } }] : [])] },
    orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
  });
  return rows.map((r) => ({ id: r.id, name: r.name, active: r.active }));
}

/** All options of a kind, active or not, fetched once per request. */
const allOptions = cache((kind: string) => fetchOptions(kind, { includeInactive: true }));

export type ItemOpt = {
  id: number;
  name: string;
  unit: string;
  defaultRate: number;
  purchaseRate: number;
  active: boolean;
  // GST (see src/lib/gst.ts)
  hsn: string | null;
  gstRate: number;
  cessRate: number;
  taxability: string;
  rateIncludesTax: boolean;
};

/** line-item options priced for purchases (supplier returns and incoming) or sales */
export function priced(items: ItemOpt[], kind: "sell" | "buy") {
  return items.map((i) => ({ ...i, defaultRate: kind === "buy" ? i.purchaseRate : i.defaultRate }));
}

export async function getItems(opts?: { includeInactive?: boolean; keepIds?: number[] }): Promise<ItemOpt[]> {
  const keep = opts?.keepIds ?? [];
  const rows = await db.item.findMany({
    where: opts?.includeInactive ? {} : { OR: [{ active: true }, ...(keep.length ? [{ id: { in: keep } }] : [])] },
    orderBy: { name: "asc" },
  });
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    unit: r.unit,
    defaultRate: num(r.defaultRate),
    purchaseRate: num(r.purchaseRate),
    active: r.active,
    hsn: r.hsn,
    gstRate: num(r.gstRate),
    cessRate: num(r.cessRate),
    taxability: r.taxability,
    rateIncludesTax: r.rateIncludesTax,
  }));
}

export type PartyOpt = {
  id: number;
  name: string;
  city: string | null;
  state: string | null;
  type: string;
  active: boolean;
  gstType: string;
  gstin: string | null;
  stateCode: string | null;
};

export async function getParties(type?: "CLIENT" | "SUPPLIER", opts?: { includeInactive?: boolean; keepIds?: number[] }): Promise<PartyOpt[]> {
  const keep = opts?.keepIds ?? [];
  const rows = await db.party.findMany({
    where: {
      ...(type ? { type } : {}),
      ...(opts?.includeInactive ? {} : { OR: [{ active: true }, ...(keep.length ? [{ id: { in: keep } }] : [])] }),
    },
    orderBy: { name: "asc" },
  });
  return rows.map((r) => ({ id: r.id, name: r.name, city: r.city, state: r.state, type: r.type, active: r.active, gstType: r.gstType, gstin: r.gstin, stateCode: r.stateCode }));
}

// ------------------------------------------------------------------ summary

export type Summary = {
  /** goods sold to clients, before returns */
  grossSales: number;
  salesReturns: number;
  /** net sales: gross sales less client returns */
  sales: number;
  /** goods bought from suppliers, before returns (not a cost by itself: unsold goods are still stock) */
  grossPurchases: number;
  purchaseReturns: number;
  freight: number;
  /** net purchases including freight, for information */
  purchases: number;
  /** what the goods that were sold cost to buy, at average purchase cost */
  cogs: number;
  /** cost of damaged or missing stock, less extra stock found (negative = gain) */
  stockLoss: number;
  /** net sales less cost of goods sold */
  grossProfit: number;
  expenses: number;
  staff: number;
  /** gross profit less freight, stock loss, expenses and staff */
  netProfit: number;
  cashIn: number;
  cashOut: number;
};

/** Average purchase cost of every item from all purchases up to `asOf`. Fetched once per request and date. */
function itemCosts(asOf: Date): Promise<Map<number, number>> {
  return itemCostsOn(asOf.toISOString());
}

const itemCostsOn = cache(async (iso: string): Promise<Map<number, number>> => {
  const asOf = new Date(iso);
  const [items, bought, blocked] = await Promise.all([
    db.item.findMany({ select: { id: true, purchaseRate: true } }),
    db.incomingLine.groupBy({ by: ["itemId"], where: { incoming: { date: { lte: asOf } } }, _sum: { quantity: true, amount: true } }),
    // GST on purchases whose input tax credit cannot be claimed is part of what the goods cost
    db.incomingLine.groupBy({
      by: ["itemId"],
      where: { incoming: { date: { lte: asOf }, itcEligible: false } },
      _sum: { cgst: true, sgst: true, igst: true, cess: true },
    }),
  ]);
  const extra = new Map(blocked.map((x) => [x.itemId, num(x._sum.cgst) + num(x._sum.sgst) + num(x._sum.igst) + num(x._sum.cess)]));
  return averageCosts(
    items.map((i) => ({ itemId: i.id, fallback: num(i.purchaseRate) })),
    bought.map((x) => ({ itemId: x.itemId, qty: num(x._sum.quantity), amount: num(x._sum.amount) + (extra.get(x.itemId) ?? 0) })),
  );
});

/** Quantities that moved in a period, per item, for the cost of goods sold. */
async function periodMoves(r: DateRange) {
  const [sold, back, adj] = await Promise.all([
    db.outgoingLine.groupBy({ by: ["itemId"], where: { outgoing: { date: dr(r) } }, _sum: { quantity: true } }),
    db.returnLine.groupBy({ by: ["itemId"], where: { returnDoc: { date: dr(r), direction: "FROM_CLIENT" } }, _sum: { quantity: true } }),
    db.stockAdjustment.groupBy({ by: ["itemId"], where: { date: dr(r) }, _sum: { quantity: true } }),
  ]);
  const q = (rows: { itemId: number; _sum: { quantity: unknown } }[]) => rows.map((x) => ({ itemId: x.itemId, qty: num(x._sum.quantity) }));
  return { sold: q(sold), returnedByClients: q(back), adjusted: q(adj) };
}

/**
 * Expenses as a cost and as cash. With input tax credit the GST on the bill is claimed back, so only the taxable
 * value is a cost; without it the whole bill is. The cash paid is always the whole bill.
 */
function expenseTotals(groups: { itcEligible: boolean; _sum: { amount: unknown; taxable: unknown } }[]) {
  let cost = 0;
  let cash = 0;
  for (const g of groups) {
    cost += expenseCost({ itcEligible: g.itcEligible, amount: g._sum.amount, taxable: g._sum.taxable });
    cash += num(g._sum.amount);
  }
  return { cost, cash };
}

export async function getSummary(r: DateRange): Promise<Summary> {
  const where = { date: dr(r) };
  const [out, inc, rets, exp, staff, pays, cost, moves] = await Promise.all([
    // sales, purchases and returns count their taxable value: GST collected is owed to the government, not income
    db.outgoing.aggregate({ where, _sum: { taxable: true } }),
    db.incoming.aggregate({ where, _sum: { taxable: true, freight: true } }),
    db.returnDoc.groupBy({ by: ["direction"], where, _sum: { taxable: true } }),
    db.expense.groupBy({ by: ["itcEligible"], where, _sum: { amount: true, taxable: true } }),
    db.staffPayment.aggregate({ where, _sum: { amount: true } }),
    db.payment.groupBy({ by: ["direction"], where: { ...where, ...notBounced }, _sum: { amount: true } }),
    itemCosts(r.to),
    periodMoves(r),
  ]);
  const byDir = (rows: { direction: string; _sum: { amount: unknown } }[], d: string) => num(rows.find((x) => x.direction === d)?._sum.amount);
  const retDir = (d: string) => num(rets.find((x) => x.direction === d)?._sum.taxable);
  const grossSales = num(out._sum.taxable);
  const salesReturns = retDir("FROM_CLIENT");
  const sales = grossSales - salesReturns;
  const grossPurchases = num(inc._sum.taxable);
  const purchaseReturns = retDir("TO_SUPPLIER");
  const freight = num(inc._sum.freight);
  const { cost: expenses, cash: expensesPaid } = expenseTotals(exp);
  const staffTotal = num(staff._sum.amount);
  const { cogs, stockLoss } = costOfSales(cost, moves);
  const grossProfit = sales - cogs;
  return {
    grossSales,
    salesReturns,
    sales,
    grossPurchases,
    purchaseReturns,
    freight,
    purchases: grossPurchases + freight - purchaseReturns,
    cogs,
    stockLoss,
    grossProfit,
    expenses,
    staff: staffTotal,
    netProfit: grossProfit - freight - stockLoss - expenses - staffTotal,
    cashIn: byDir(pays, "IN"),
    cashOut: byDir(pays, "OUT") + expensesPaid + staffTotal,
  };
}

/** One month: sales, purchases (for information), cost of goods sold, all other costs, and profit. */
export type MonthRow = { month: string; sales: number; purchases: number; cogs: number; expenses: number; profit: number };

export async function getMonthly(r: DateRange): Promise<MonthRow[]> {
  const where = { date: dr(r) };
  const [out, inc, ret, exp, staff, soldLines, backLines, adj, cost] = await Promise.all([
    db.outgoing.findMany({ where, select: { date: true, taxable: true } }),
    db.incoming.findMany({ where, select: { date: true, taxable: true, freight: true } }),
    db.returnDoc.findMany({ where, select: { date: true, taxable: true, direction: true } }),
    db.expense.findMany({ where, select: { date: true, amount: true, taxable: true, itcEligible: true } }),
    db.staffPayment.findMany({ where, select: { date: true, amount: true } }),
    db.outgoingLine.findMany({ where: { outgoing: where }, select: { itemId: true, quantity: true, outgoing: { select: { date: true } } } }),
    db.returnLine.findMany({ where: { returnDoc: { ...where, direction: "FROM_CLIENT" } }, select: { itemId: true, quantity: true, returnDoc: { select: { date: true } } } }),
    db.stockAdjustment.findMany({ where, select: { date: true, itemId: true, quantity: true } }),
    itemCosts(r.to),
  ]);
  const months = monthsBetween(r.from, r.to);
  const idx = new Map(months.map((m, i) => [m.getTime(), i]));
  const rows = months.map((m) => ({ month: monthLabel(m), sales: 0, purchases: 0, cogs: 0, expenses: 0, profit: 0 }));
  const at = (d: Date) => idx.get(startOfMonth(d).getTime());
  const add = (d: Date, fn: (row: MonthRow) => void) => {
    const i = at(d);
    if (i !== undefined) fn(rows[i]);
  };
  const unit = (id: number) => cost.get(id) ?? 0;
  for (const o of out) add(o.date, (x) => (x.sales += num(o.taxable)));
  for (const o of inc) {
    add(o.date, (x) => {
      x.purchases += num(o.taxable) + num(o.freight);
      x.expenses += num(o.freight); // freight is a cost of buying, counted when it is paid for
    });
  }
  for (const o of ret) {
    add(o.date, (x) => {
      if (o.direction === "FROM_CLIENT") x.sales -= num(o.taxable);
      else x.purchases -= num(o.taxable);
    });
  }
  for (const l of soldLines) add(l.outgoing.date, (x) => (x.cogs += num(l.quantity) * unit(l.itemId)));
  for (const l of backLines) add(l.returnDoc.date, (x) => (x.cogs -= num(l.quantity) * unit(l.itemId)));
  for (const a of adj) add(a.date, (x) => (x.expenses -= num(a.quantity) * unit(a.itemId))); // damage and shortage are losses
  for (const o of exp) add(o.date, (x) => (x.expenses += expenseCost(o)));
  for (const o of staff) add(o.date, (x) => (x.expenses += num(o.amount)));
  const paise = (v: number) => Math.round(v * 100) / 100;
  for (const row of rows) {
    row.sales = paise(row.sales);
    row.purchases = paise(row.purchases);
    row.cogs = paise(row.cogs);
    row.expenses = paise(row.expenses);
    row.profit = paise(row.sales - row.cogs - row.expenses);
  }
  return rows;
}

export type Slice = { name: string; value: number; color?: string };

/** fixed colors by position in the settings order, so a category keeps its color across filters */
export function categoryColorMap(orderedNames: string[]): Record<string, string> {
  const map: Record<string, string> = {};
  orderedNames.forEach((n, i) => {
    map[n] = `var(--series-${(i % 6) + 1})`;
  });
  map["Other"] = "var(--muted-foreground)";
  return map;
}

export async function getCategoryOrder(): Promise<string[]> {
  const cats = await allOptions("EXPENSE_CATEGORY");
  return [...cats.map((c) => c.name), "Staff"];
}

export async function getExpenseByCategory(r: DateRange, includeStaff: boolean): Promise<Slice[]> {
  const [groups, cats, staff, order] = await Promise.all([
    db.expense.groupBy({ by: ["categoryId", "itcEligible"], where: { date: dr(r) }, _sum: { amount: true, taxable: true } }),
    allOptions("EXPENSE_CATEGORY"),
    includeStaff ? db.staffPayment.aggregate({ where: { date: dr(r) }, _sum: { amount: true } }) : Promise.resolve(null),
    getCategoryOrder(),
  ]);
  const names = new Map(cats.map((c) => [c.id, c.name]));
  const byCat = new Map<number, number>();
  for (const g of groups) byCat.set(g.categoryId, (byCat.get(g.categoryId) ?? 0) + expenseCost({ itcEligible: g.itcEligible, amount: g._sum.amount, taxable: g._sum.taxable }));
  const raw: Slice[] = [...byCat]
    .map(([id, value]) => ({ name: names.get(id) ?? "Other", value }))
    .filter((g) => g.value > 0);
  if (staff && num(staff._sum.amount) > 0) raw.push({ name: "Staff", value: num(staff._sum.amount) });
  const folded = foldToOther(raw, 6);
  const rank = (n: string) => (n === "Other" ? 999 : order.indexOf(n) === -1 ? 998 : order.indexOf(n));
  folded.sort((a, b) => rank(a.name) - rank(b.name));
  const colors = categoryColorMap(order);
  return folded.map((f) => ({ ...f, color: colors[f.name] ?? "var(--muted-foreground)" }));
}

// ------------------------------------------------------------------ stock

export type StockRow = {
  id: number;
  name: string;
  unit: string;
  totalIn: number;
  totalOut: number;
  adjust: number;
  balance: number;
  avgRate: number;
  value: number;
  lowStockLevel: number;
  isLow: boolean;
  active: boolean;
};

/** Stock of every item. Fetched once per request (the dashboard and its attention panel share it). */
export const getStock = cache(async (): Promise<StockRow[]> => {
  const [items, inc, out, retIn, retOut, adj] = await Promise.all([
    db.item.findMany({ orderBy: { name: "asc" } }),
    db.incomingLine.groupBy({ by: ["itemId"], _sum: { quantity: true, amount: true } }),
    db.outgoingLine.groupBy({ by: ["itemId"], _sum: { quantity: true } }),
    db.returnLine.groupBy({ by: ["itemId"], where: { returnDoc: { direction: "FROM_CLIENT" } }, _sum: { quantity: true } }),
    db.returnLine.groupBy({ by: ["itemId"], where: { returnDoc: { direction: "TO_SUPPLIER" } }, _sum: { quantity: true } }),
    db.stockAdjustment.groupBy({ by: ["itemId"], _sum: { quantity: true } }),
  ]);
  const mi = new Map(inc.map((x) => [x.itemId, x._sum]));
  const mo = new Map(out.map((x) => [x.itemId, num(x._sum.quantity)]));
  const mri = new Map(retIn.map((x) => [x.itemId, num(x._sum.quantity)]));
  const mro = new Map(retOut.map((x) => [x.itemId, num(x._sum.quantity)]));
  const ma = new Map(adj.map((x) => [x.itemId, num(x._sum.quantity)]));
  return items.map((it) => {
    const i = mi.get(it.id);
    const totalIn = num(i?.quantity);
    const totalOut = mo.get(it.id) ?? 0;
    const adjust = (mri.get(it.id) ?? 0) - (mro.get(it.id) ?? 0) + (ma.get(it.id) ?? 0);
    const balance = totalIn - totalOut + adjust;
    // average purchase cost; an item never bought is valued at its purchase price, never at the selling price
    const avgRate = totalIn > 0 ? num(i?.amount) / totalIn : num(it.purchaseRate);
    const low = num(it.lowStockLevel);
    return {
      id: it.id,
      name: it.name,
      unit: it.unit,
      totalIn,
      totalOut,
      adjust,
      balance,
      avgRate,
      value: Math.max(balance, 0) * avgRate,
      lowStockLevel: low,
      isLow: low > 0 && balance <= low,
      active: it.active,
    };
  });
});

// ------------------------------------------------------------------ party balances

export type PartyBalance = {
  id: number;
  name: string;
  phone: string | null;
  city: string | null;
  state: string | null;
  creditDays: number;
  active: boolean;
  opening: number;
  billed: number;
  paid: number;
  returns: number;
  balance: number;
};

// Shared by party balances and ageing, so a page that shows both (the dashboard) asks only once per request.
const partiesOf = cache(async (type: "CLIENT" | "SUPPLIER") => db.party.findMany({ where: { type }, orderBy: { name: "asc" } }));
const paidByParty = cache(async (direction: "IN" | "OUT") =>
  db.payment.groupBy({ by: ["partyId"], where: { direction, ...notBounced }, _sum: { amount: true } }),
);
const returnedByParty = cache(async (direction: "FROM_CLIENT" | "TO_SUPPLIER") =>
  db.returnDoc.groupBy({ by: ["partyId"], where: { direction }, _sum: { amount: true } }),
);

export async function getPartyBalances(type: "CLIENT" | "SUPPLIER"): Promise<PartyBalance[]> {
  const isClient = type === "CLIENT";
  const [parties, billed, freight, paid, rets] = await Promise.all([
    partiesOf(type),
    isClient
      ? db.outgoing.groupBy({ by: ["partyId"], _sum: { amount: true } })
      : db.incoming.groupBy({ by: ["partyId"], _sum: { amount: true } }),
    isClient ? Promise.resolve([]) : db.incoming.groupBy({ by: ["partyId"], _sum: { freight: true } }),
    paidByParty(isClient ? "IN" : "OUT"),
    returnedByParty(isClient ? "FROM_CLIENT" : "TO_SUPPLIER"),
  ]);
  const mb = new Map(billed.map((b) => [b.partyId, num((b._sum as { amount?: unknown }).amount)]));
  const mf = new Map((freight as { partyId: number; _sum: { freight?: unknown } }[]).map((b) => [b.partyId, num(b._sum.freight)]));
  const mp = new Map(paid.map((b) => [b.partyId, num(b._sum.amount)]));
  const mr = new Map(rets.map((b) => [b.partyId, num(b._sum.amount)]));
  return parties.map((p) => {
    const opening = num(p.openingBalance);
    const b = (mb.get(p.id) ?? 0) + (mf.get(p.id) ?? 0);
    const pd = mp.get(p.id) ?? 0;
    const rt = mr.get(p.id) ?? 0;
    return {
      id: p.id,
      name: p.name,
      phone: p.phone,
      city: p.city,
      state: p.state,
      creditDays: p.creditDays,
      active: p.active,
      opening,
      billed: b,
      paid: pd,
      returns: rt,
      balance: opening + b - pd - rt,
    };
  });
}

export type StatementEntry = {
  key: string;
  date: Date;
  kind: "OPENING" | "BILL" | "PAYMENT" | "RETURN" | "BOUNCED";
  ref: string;
  details: string;
  debit: number;
  credit: number;
  balance: number;
  pending?: boolean;
};

function q2(n: number | string): string {
  return String(Math.round(num(n) * 100) / 100);
}

export async function getStatement(partyId: number) {
  const party = await db.party.findUnique({ where: { id: partyId } });
  if (!party) return null;
  const isClient = party.type === "CLIENT";
  const [docs, payments, returns] = await Promise.all([
    isClient
      ? db.outgoing.findMany({ where: { partyId }, include: { lines: { include: { item: true } } } })
      : db.incoming.findMany({ where: { partyId }, include: { lines: { include: { item: true } } } }),
    db.payment.findMany({ where: { partyId }, include: { mode: true, term: true } }),
    db.returnDoc.findMany({ where: { partyId }, include: { lines: { include: { item: true } } } }),
  ]);
  type Raw = Omit<StatementEntry, "balance"> & { sort: number; id: number };
  const raw: Raw[] = [];
  for (const d of docs as unknown as {
    id: number;
    date: Date;
    createdAt: Date;
    amount: unknown;
    freight?: unknown;
    challanNo?: string | null;
    billNo?: string | null;
    lines: { item: { name: string; unit: string }; quantity: unknown; rate: unknown }[];
  }[]) {
    const detail = d.lines.map((l) => `${l.item.name} ${q2(num(l.quantity))} ${l.item.unit} @ ${q2(num(l.rate))}`).join(", ");
    const fr = num(d.freight);
    raw.push({
      key: `b${d.id}`,
      id: d.id,
      date: d.date,
      sort: d.createdAt.getTime(),
      kind: "BILL",
      ref: (isClient ? d.challanNo : d.billNo) ?? "",
      details: detail + (fr > 0 ? ` + freight ${q2(fr)}` : ""),
      debit: num(d.amount) + fr,
      credit: 0,
    });
  }
  for (const p of payments) {
    const bounced = p.chequeStatus === "BOUNCED";
    let detail = p.mode?.name ?? "";
    const termName = p.term?.name;
    if (termName) detail += `${detail ? " · " : ""}${termName}`;
    if (p.chequeNo) detail += `${detail ? " · " : ""}cheque ${p.chequeNo}${p.bankName ? ` (${p.bankName})` : ""}`;
    else if (p.reference) detail += `${detail ? " · " : ""}${p.reference}`;
    if (bounced) detail += ` - cheque bounced, ${q2(num(p.amount))} not counted`;
    else if (p.chequeStatus === "PENDING") detail += " - cheque not cleared yet";
    raw.push({
      key: `p${p.id}`,
      id: p.id,
      date: p.date,
      sort: p.createdAt.getTime(),
      kind: bounced ? "BOUNCED" : "PAYMENT",
      ref: p.chequeNo ?? p.reference ?? "",
      details: detail,
      debit: 0,
      credit: bounced ? 0 : num(p.amount),
      pending: p.chequeStatus === "PENDING",
    });
  }
  for (const r of returns) {
    const detail = r.lines.map((l) => `${l.item.name} ${q2(num(l.quantity))} ${l.item.unit} @ ${q2(num(l.rate))}`).join(", ");
    raw.push({
      key: `r${r.id}`,
      id: r.id,
      date: r.date,
      sort: r.createdAt.getTime(),
      kind: "RETURN",
      ref: r.reference ?? "",
      details: `Goods returned: ${detail}${r.reason ? ` (${r.reason})` : ""}`,
      debit: 0,
      credit: num(r.amount),
    });
  }
  raw.sort((a, b) => a.date.getTime() - b.date.getTime() || a.sort - b.sort || a.id - b.id);
  const opening = num(party.openingBalance);
  let bal = opening;
  const entries: StatementEntry[] = raw.map((e) => {
    bal += e.debit - e.credit;
    const { sort: _s, id: _i, ...rest } = e;
    void _s;
    void _i;
    return { ...rest, balance: bal };
  });
  const billed = entries.reduce((s, e) => s + e.debit, 0);
  const credited = entries.filter((e) => e.kind === "PAYMENT").reduce((s, e) => s + e.credit, 0);
  const returned = entries.filter((e) => e.kind === "RETURN").reduce((s, e) => s + e.credit, 0);
  return {
    party,
    isClient,
    opening,
    billed,
    paid: credited,
    returns: returned,
    balance: bal,
    entries,
  };
}

// ------------------------------------------------------------------ payments breakdown

export async function getPaymentBreakdown(r: DateRange, by: "mode" | "term", direction: "IN" | "OUT" = "IN"): Promise<Slice[]> {
  const kind = by === "mode" ? "PAYMENT_MODE" : "PAYMENT_TERM";
  const [groups, opts] = await Promise.all([
    db.payment.groupBy({
      by: [by === "mode" ? "modeId" : "termId"],
      where: { date: dr(r), direction, ...notBounced },
      _sum: { amount: true },
    }),
    allOptions(kind),
  ]);
  const names = new Map(opts.map((o) => [o.id, o.name]));
  const raw: Slice[] = (groups as unknown as { modeId?: number | null; termId?: number | null; _sum: { amount: unknown } }[])
    .map((g) => ({ name: names.get((by === "mode" ? g.modeId : g.termId) ?? -1) ?? "Other", value: num(g._sum.amount) }))
    .filter((g) => g.value > 0);
  const folded = foldToOther(raw, 6);
  const order = opts.map((o) => o.name);
  folded.sort((a, b) => (a.name === "Other" ? 999 : order.indexOf(a.name)) - (b.name === "Other" ? 999 : order.indexOf(b.name)));
  const colors = categoryColorMap(order);
  return folded.map((f) => ({ ...f, color: colors[f.name] }));
}

// ------------------------------------------------------------------ ageing

export type AgeingRow = AgeBuckets & {
  id: number;
  name: string;
  phone: string | null;
  creditDays: number;
};

export type Ageing = {
  rows: AgeingRow[];
  totals: { notDue: number; d1_30: number; d31_60: number; d61_90: number; d90plus: number; total: number };
  asOf: Date;
};

export async function getAgeing(type: "CLIENT" | "SUPPLIER", asOf: Date = todayDate()): Promise<Ageing> {
  const isClient = type === "CLIENT";
  const [parties, docs, paid, rets] = await Promise.all([
    partiesOf(type),
    isClient
      ? db.outgoing.findMany({ select: { partyId: true, date: true, amount: true } })
      : db.incoming.findMany({ select: { partyId: true, date: true, amount: true, freight: true } }),
    paidByParty(isClient ? "IN" : "OUT"),
    returnedByParty(isClient ? "FROM_CLIENT" : "TO_SUPPLIER"),
  ]);
  const billsBy = new Map<number, { date: Date; amount: number }[]>();
  for (const d of docs as { partyId: number; date: Date; amount: unknown; freight?: unknown }[]) {
    const arr = billsBy.get(d.partyId) ?? [];
    arr.push({ date: d.date, amount: num(d.amount) + num(d.freight) });
    billsBy.set(d.partyId, arr);
  }
  const mp = new Map(paid.map((x) => [x.partyId, num(x._sum.amount)]));
  const mr = new Map(rets.map((x) => [x.partyId, num(x._sum.amount)]));
  const rows: AgeingRow[] = [];
  for (const p of parties) {
    const bills = [...(billsBy.get(p.id) ?? [])];
    const opening = num(p.openingBalance);
    if (opening !== 0) {
      const d = p.createdAt;
      bills.push({ date: new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())), amount: opening });
    }
    const credits = (mp.get(p.id) ?? 0) + (mr.get(p.id) ?? 0);
    const b = ageBills(bills, credits, p.creditDays, asOf);
    if (b.total > 0.5) rows.push({ ...b, id: p.id, name: p.name, phone: p.phone, creditDays: p.creditDays });
  }
  rows.sort((a, b) => b.oldestOverdueDays - a.oldestOverdueDays || b.total - a.total);
  const totals = rows.reduce(
    (t, r) => ({
      notDue: t.notDue + r.notDue,
      d1_30: t.d1_30 + r.d1_30,
      d31_60: t.d31_60 + r.d31_60,
      d61_90: t.d61_90 + r.d61_90,
      d90plus: t.d90plus + r.d90plus,
      total: t.total + r.total,
    }),
    { notDue: 0, d1_30: 0, d31_60: 0, d61_90: 0, d90plus: 0, total: 0 },
  );
  return { rows, totals, asOf };
}

// ------------------------------------------------------------------ dashboard helpers

export async function getTodayStats(today: Date) {
  const r = { from: today, to: today };
  const [summary, deliveries, purchases] = await Promise.all([
    getSummary(r),
    db.outgoing.count({ where: { date: today } }),
    db.incoming.count({ where: { date: today } }),
  ]);
  return { summary, deliveries, purchases };
}

export async function getAttention(asOf: Date, stockRows?: StockRow[]) {
  const [cheques, ageing, stock] = await Promise.all([
    db.payment.aggregate({ where: { chequeStatus: "PENDING" }, _count: true, _sum: { amount: true } }),
    getAgeing("CLIENT", asOf),
    stockRows ?? getStock(),
  ]);
  const overdue30 = ageing.rows.filter((r) => r.d31_60 + r.d61_90 + r.d90plus > 0.5);
  return {
    chequeCount: cheques._count,
    chequeAmount: num(cheques._sum.amount),
    overdueAmount: overdue30.reduce((s, r) => s + r.d31_60 + r.d61_90 + r.d90plus, 0),
    overdueClients: overdue30.length,
    lowItems: stock.filter((s) => s.isLow && s.active),
  };
}

export async function getPendingCheques() {
  const a = await db.payment.aggregate({ where: { chequeStatus: "PENDING" }, _count: true, _sum: { amount: true } });
  return { count: a._count, amount: num(a._sum.amount) };
}

export { addDays, daysBetween };
