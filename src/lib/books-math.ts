// Tally-style books: ledger account groups, depreciation, trial balance and balance sheet. Pure functions only, so the
// pages, the Excel export and the unit tests all share the same arithmetic. Amounts are signed: debit positive,
// credit negative.

import { addDays, utc } from "@/lib/dates";

const DAY = 86400000;
const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

// ------------------------------------------------------------------ groups

export type AccountGroup =
  | "CAPITAL"
  | "DRAWINGS"
  | "LOAN_LIABILITY"
  | "LOAN_ASSET"
  | "FIXED_ASSET"
  | "CURRENT_ASSET"
  | "CURRENT_LIABILITY"
  | "BANK"
  | "CASH"
  | "INDIRECT_INCOME"
  | "DIRECT_INCOME"
  | "INDIRECT_EXPENSE"
  | "DIRECT_EXPENSE"
  | "DUTIES_TAXES";

/** what a line is on the balance sheet, or in the profit and loss account */
export type Nature = "capital" | "liability" | "asset" | "tax" | "income" | "expense";

export const ACCOUNT_GROUPS: { value: AccountGroup; label: string; nature: Nature; hint: string }[] = [
  { value: "CAPITAL", label: "Capital account", nature: "capital", hint: "Money the owners put in" },
  { value: "DRAWINGS", label: "Drawings", nature: "capital", hint: "Money the owners took out for personal use" },
  { value: "LOAN_LIABILITY", label: "Loans taken", nature: "liability", hint: "Bank loans, loans from others" },
  { value: "CURRENT_LIABILITY", label: "Current liabilities", nature: "liability", hint: "Outstanding bills, deposits received" },
  { value: "DUTIES_TAXES", label: "Duties and taxes", nature: "tax", hint: "Professional tax, other taxes payable" },
  { value: "FIXED_ASSET", label: "Fixed assets", nature: "asset", hint: "Vehicles, machines, furniture, computers" },
  { value: "LOAN_ASSET", label: "Loans given", nature: "asset", hint: "Loans and advances given, deposits paid" },
  { value: "CURRENT_ASSET", label: "Current assets", nature: "asset", hint: "Prepaid expenses, other receivables" },
  { value: "BANK", label: "Bank accounts", nature: "asset", hint: "Each bank account" },
  { value: "CASH", label: "Cash in hand", nature: "asset", hint: "Cash boxes" },
  { value: "DIRECT_INCOME", label: "Direct income", nature: "income", hint: "Income from the main business besides sales" },
  { value: "INDIRECT_INCOME", label: "Other income", nature: "income", hint: "Interest, commission, discount received, rent" },
  { value: "DIRECT_EXPENSE", label: "Direct expenses", nature: "expense", hint: "Costs of making or buying goods, besides purchases" },
  { value: "INDIRECT_EXPENSE", label: "Indirect expenses", nature: "expense", hint: "Interest paid, bank charges, other running costs" },
];

export const GROUP_VALUES = ACCOUNT_GROUPS.map((g) => g.value);
const GROUP = new Map(ACCOUNT_GROUPS.map((g) => [g.value, g]));

export const groupLabel = (g: string) => GROUP.get(g as AccountGroup)?.label ?? g;
export const groupNature = (g: string): Nature => GROUP.get(g as AccountGroup)?.nature ?? "asset";
export const isPnlGroup = (g: string) => {
  const n = groupNature(g);
  return n === "income" || n === "expense";
};

// ------------------------------------------------------------------ financial year

/** 1 April of the Indian financial year that contains d (UTC midnight) */
export function fyStartOf(d: Date): Date {
  const y = d.getUTCMonth() >= 3 ? d.getUTCFullYear() : d.getUTCFullYear() - 1;
  return utc(y, 3, 1);
}

/** "2026-27" */
export function fyLabel(d: Date): string {
  const y = fyStartOf(d).getUTCFullYear();
  return `${y}-${String((y + 1) % 100).padStart(2, "0")}`;
}

// ------------------------------------------------------------------ depreciation

/** money added to (positive) or taken out of (negative) a fixed asset on a date */
export type AssetMove = { date: Date; amount: number };

/**
 * Depreciation on the written-down value, charged day by day between `from` and `to` (both included).
 *
 * Each financial year the asset is depreciated at `rate` percent of its value at the start of the year; anything added
 * during the year is depreciated from the day it was added, anything sold from the day it went. The value carried into
 * the next year is the value less that year's depreciation. `opening` is the value on `openingDate`.
 */
export function depreciation(asset: { rate: number; opening: number; openingDate: Date; moves: AssetMove[] }, from: Date, to: Date): number {
  const rate = asset.rate / 100;
  if (!(rate > 0) || to.getTime() < from.getTime()) return 0;
  const moves = [{ date: asset.openingDate, amount: asset.opening }, ...asset.moves]
    .filter((m) => m.amount !== 0)
    .sort((a, b) => a.date.getTime() - b.date.getTime());
  if (!moves.length) return 0;
  let fy = fyStartOf(moves[0].date);
  let carried = 0;
  let total = 0;
  let i = 0;
  while (fy.getTime() <= to.getTime()) {
    const next = utc(fy.getUTCFullYear() + 1, 3, 1);
    const daysInYear = Math.round((next.getTime() - fy.getTime()) / DAY);
    const perDay = rate / daysInYear;
    let value = carried;
    let yearDep = 0;
    for (let d = fy; d.getTime() < next.getTime(); d = addDays(d, 1)) {
      while (i < moves.length && moves[i].date.getTime() <= d.getTime()) value += moves[i++].amount;
      // depreciation is on the value at the start of the year plus what was added since, never below zero
      const dep = Math.max(value, 0) * perDay;
      yearDep += dep;
      if (d.getTime() >= from.getTime() && d.getTime() <= to.getTime()) total += dep;
    }
    carried = value - yearDep;
    fy = next;
  }
  return r2(total);
}

// ------------------------------------------------------------------ trial balance

export type TbSection =
  | "Capital account"
  | "Loans (liability)"
  | "Current liabilities"
  | "Duties and taxes"
  | "Sundry creditors"
  | "Fixed assets"
  | "Loans and advances (asset)"
  | "Current assets"
  | "Sundry debtors"
  | "Cash and bank"
  | "Stock"
  | "Sales accounts"
  | "Purchase accounts"
  | "Direct incomes"
  | "Direct expenses"
  | "Indirect incomes"
  | "Indirect expenses"
  | "Profit and loss account"
  | "Difference in opening balances";

export const TB_SECTION_ORDER: TbSection[] = [
  "Capital account",
  "Profit and loss account",
  "Difference in opening balances",
  "Loans (liability)",
  "Current liabilities",
  "Duties and taxes",
  "Sundry creditors",
  "Fixed assets",
  "Loans and advances (asset)",
  "Current assets",
  "Sundry debtors",
  "Cash and bank",
  "Stock",
  "Sales accounts",
  "Purchase accounts",
  "Direct incomes",
  "Direct expenses",
  "Indirect incomes",
  "Indirect expenses",
];

/** One ledger. amount: debit positive, credit negative. */
export type TbLine = { key: string; name: string; section: TbSection; nature: Nature | "stock"; amount: number };

export const sectionOfGroup = (g: string): TbSection => {
  switch (g) {
    case "CAPITAL":
    case "DRAWINGS":
      return "Capital account";
    case "LOAN_LIABILITY":
      return "Loans (liability)";
    case "CURRENT_LIABILITY":
      return "Current liabilities";
    case "DUTIES_TAXES":
      return "Duties and taxes";
    case "FIXED_ASSET":
      return "Fixed assets";
    case "LOAN_ASSET":
      return "Loans and advances (asset)";
    case "BANK":
    case "CASH":
      return "Cash and bank";
    case "DIRECT_INCOME":
      return "Direct incomes";
    case "INDIRECT_INCOME":
      return "Indirect incomes";
    case "DIRECT_EXPENSE":
      return "Direct expenses";
    case "INDIRECT_EXPENSE":
      return "Indirect expenses";
    default:
      return "Current assets";
  }
};

export const isNominal = (l: Pick<TbLine, "nature">) => l.nature === "income" || l.nature === "expense";

/** Adds an amount to a ledger in a map of ledgers (creating it on first use). */
export function post(map: Map<string, TbLine>, line: Omit<TbLine, "amount">, amount: number): void {
  if (!amount) return;
  const cur = map.get(line.key);
  if (cur) cur.amount += amount;
  else map.set(line.key, { ...line, amount });
}

export type TrialBalance = {
  lines: TbLine[];
  debit: number;
  credit: number;
  /** debit less credit: zero when the books agree */
  difference: number;
};

/**
 * Trial balance for a financial year as at a date, in the form Tally shows it: balance sheet ledgers at their closing
 * balance, income and expense ledgers for the year only, the stock at the start of the year, and the profit of earlier
 * years as one line.
 *
 * @param now      every ledger from the start of the books to the date
 * @param before   every ledger from the start of the books to the day before the year began
 * @param stock    stock value at the start of the books, and at the day before the year began
 */
export function trialBalance(now: TbLine[], before: TbLine[], stock: { booksOpening: number; yearOpening: number }): TrialBalance {
  const prior = new Map(before.filter(isNominal).map((l) => [l.key, l.amount]));
  const lines: TbLine[] = [];
  let nominalBefore = 0;
  for (const v of prior.values()) nominalBefore += v;
  for (const l of now) {
    if (l.nature === "stock") continue;
    const amount = isNominal(l) ? l.amount - (prior.get(l.key) ?? 0) : l.amount;
    if (Math.abs(amount) >= 0.005) lines.push({ ...l, amount: r2(amount) });
  }
  if (Math.abs(stock.yearOpening) >= 0.005) {
    lines.push({ key: "stock:opening", name: "Opening stock", section: "Stock", nature: "stock", amount: r2(stock.yearOpening) });
  }
  // earlier years: their income and expenses, plus the change in stock over those years
  const broughtForward = r2(stock.booksOpening + nominalBefore - stock.yearOpening);
  if (Math.abs(broughtForward) >= 0.005) {
    lines.push({ key: "pl:bf", name: "Profit and loss account (earlier years)", section: "Profit and loss account", nature: "capital", amount: broughtForward });
  }
  const order = (s: TbSection) => TB_SECTION_ORDER.indexOf(s);
  lines.sort((a, b) => order(a.section) - order(b.section) || a.name.localeCompare(b.name));
  let debit = 0;
  let credit = 0;
  for (const l of lines) {
    if (l.amount > 0) debit += l.amount;
    else credit -= l.amount;
  }
  return { lines, debit: r2(debit), credit: r2(credit), difference: r2(debit - credit) };
}

// ------------------------------------------------------------------ profit and loss and balance sheet

export type BsRow = { key: string; name: string; amount: number; section: TbSection };

export type BalanceSheet = {
  /** capital, profit, loans and liabilities: positive = owed by the business */
  liabilities: BsRow[];
  /** positive = owned by the business */
  assets: BsRow[];
  totalLiabilities: number;
  totalAssets: number;
  /** liabilities less assets: zero when the books agree */
  difference: number;
  /** income less expenses for the year, with the change in stock */
  profitForYear: number;
  closingStock: number;
};

/**
 * Balance sheet from a trial balance and the closing stock. The year's income and expense ledgers become one profit
 * line; GST ledgers are set off against each other and shown as one payable or one credit balance.
 */
export function balanceSheet(tb: TrialBalance, closingStock: number): BalanceSheet {
  let nominal = 0;
  let openingStock = 0;
  let gst = 0;
  const liabilities: BsRow[] = [];
  const assets: BsRow[] = [];
  for (const l of tb.lines) {
    if (isNominal(l)) nominal += l.amount;
    else if (l.nature === "stock") openingStock += l.amount;
    else if (l.nature === "tax") gst += l.amount;
    else if (l.nature === "asset") assets.push({ key: l.key, name: l.name, amount: l.amount, section: l.section });
    else liabilities.push({ key: l.key, name: l.name, amount: -l.amount, section: l.section });
  }
  const profitForYear = r2(-nominal + closingStock - openingStock);
  liabilities.push({ key: "pl:year", name: "Profit and loss account (this year)", amount: profitForYear, section: "Profit and loss account" });
  if (Math.abs(gst) >= 0.005) {
    if (gst < 0) liabilities.push({ key: "tax:net", name: "Duties and taxes payable (GST and others, net)", amount: r2(-gst), section: "Duties and taxes" });
    else assets.push({ key: "tax:net", name: "Tax credit receivable (GST and others, net)", amount: r2(gst), section: "Current assets" });
  }
  if (Math.abs(closingStock) >= 0.005) assets.push({ key: "stock:closing", name: "Closing stock", amount: r2(closingStock), section: "Stock" });
  const order = (s: TbSection) => TB_SECTION_ORDER.indexOf(s);
  const sort = (rows: BsRow[]) => rows.sort((a, b) => order(a.section) - order(b.section) || a.name.localeCompare(b.name));
  sort(liabilities);
  sort(assets);
  const totalLiabilities = r2(liabilities.reduce((s, x) => s + x.amount, 0));
  const totalAssets = r2(assets.reduce((s, x) => s + x.amount, 0));
  return { liabilities, assets, totalLiabilities, totalAssets, difference: r2(totalLiabilities - totalAssets), profitForYear, closingStock: r2(closingStock) };
}

// ------------------------------------------------------------------ journals in the profit and loss

export type BooksPnl = {
  directIncome: number;
  indirectIncome: number;
  directExpense: number;
  indirectExpense: number;
  depreciation: number;
  /** income less expenses less depreciation: what the books add to net profit */
  net: number;
};

export const ZERO_BOOKS: BooksPnl = { directIncome: 0, indirectIncome: 0, directExpense: 0, indirectExpense: 0, depreciation: 0, net: 0 };

/** Income and expenses from journal vouchers (each one debit account and one credit account). */
export function journalPnl(
  journals: { debitGroup: string; creditGroup: string; amount: number }[],
  dep = 0,
): BooksPnl {
  const t = { directIncome: 0, indirectIncome: 0, directExpense: 0, indirectExpense: 0 };
  const add = (group: string, signedDebit: number) => {
    if (group === "DIRECT_INCOME") t.directIncome -= signedDebit;
    else if (group === "INDIRECT_INCOME") t.indirectIncome -= signedDebit;
    else if (group === "DIRECT_EXPENSE") t.directExpense += signedDebit;
    else if (group === "INDIRECT_EXPENSE") t.indirectExpense += signedDebit;
  };
  for (const j of journals) {
    add(j.debitGroup, j.amount);
    add(j.creditGroup, -j.amount);
  }
  const out = {
    directIncome: r2(t.directIncome),
    indirectIncome: r2(t.indirectIncome),
    directExpense: r2(t.directExpense),
    indirectExpense: r2(t.indirectExpense),
    depreciation: r2(dep),
  };
  return { ...out, net: r2(out.directIncome + out.indirectIncome - out.directExpense - out.indirectExpense - out.depreciation) };
}
