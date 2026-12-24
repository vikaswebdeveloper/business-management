// Input checks shared by all server actions. Pure functions, no database, so they are easy to test.
import { parseISODate } from "@/lib/dates";
import { lineAmount, sumAmounts } from "@/lib/money";

export class InputError extends Error {}

export const MAX_TEXT = 500;
export const MAX_NOTE = 1000;
export const MAX_AMOUNT = 999_999_999;
export const MAX_QTY = 10_000_000;

const LABELS: Record<string, string> = {
  partyId: "Party",
  typeId: "Type",
  modeId: "Mode",
  termId: "Terms",
  categoryId: "Category",
  staffId: "Staff member",
  itemId: "Item",
  wageAmount: "Wage",
  defaultRate: "Default rate",
  purchaseRate: "Purchase rate",
  lowStockLevel: "Low-stock level",
  openingBalance: "Opening balance",
  creditDays: "Credit days",
  truckNo: "Truck number",
  driverName: "Driver name",
};

export function label(key: string): string {
  if (LABELS[key]) return LABELS[key];
  const spaced = key.replace(/([A-Z])/g, " $1").trim();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1).toLowerCase();
}

/** removes control characters (they have no place in business data) */
export function cleanText(v: string): string {
  let out = "";
  for (const ch of v) {
    const c = ch.codePointAt(0)!;
    if (c < 32 && c !== 10 && c !== 13 && c !== 9) continue;
    if (c === 127) continue;
    out += ch;
  }
  return out.trim();
}

export function str(fd: FormData, key: string, required?: false): string | null;
export function str(fd: FormData, key: string, required: true): string;
export function str(fd: FormData, key: string, required = false): string | null {
  const v = fd.get(key);
  const t = typeof v === "string" ? cleanText(v) : "";
  const max = key === "note" || key === "address" || key === "reason" ? MAX_NOTE : key === "password" ? 256 : MAX_TEXT;
  if (t.length > max) throw new InputError(`${label(key)} is too long (max ${max} characters)`);
  if (!t) {
    if (required) throw new InputError(`${label(key)} is required`);
    return null;
  }
  return t;
}

export function decimal(fd: FormData, key: string, required = false): string {
  const raw = fd.get(key);
  const t = typeof raw === "string" ? raw.trim() : "";
  if (!t) {
    if (required) throw new InputError(`${label(key)} is required`);
    return "0";
  }
  const n = Number(t);
  if (!Number.isFinite(n) || n < 0) throw new InputError(`${label(key)} must be a positive number`);
  if (required && n <= 0) throw new InputError(`${label(key)} must be more than 0`);
  if (n > MAX_AMOUNT) throw new InputError(`${label(key)} is too large`);
  return t;
}

export function intId(fd: FormData, key: string, required = false): number | null {
  const v = str(fd, key, false);
  if (!v) {
    if (required) throw new InputError(`${label(key)} is required`);
    return null;
  }
  const n = Number.parseInt(v, 10);
  if (!Number.isFinite(n) || !/^\d+$/.test(v) || n > 2_000_000_000) throw new InputError(`${label(key)} is invalid`);
  return n;
}

export function oneOf<T extends string>(fd: FormData, key: string, allowed: readonly T[], fallback: T): T {
  const v = str(fd, key, false);
  return v && (allowed as readonly string[]).includes(v) ? (v as T) : fallback;
}

export function dateOf(fd: FormData, key = "date"): Date {
  const d = parseISODate(str(fd, key, false));
  if (!d || d.getUTCFullYear() < 2000 || d.getUTCFullYear() > 2100) throw new InputError("Date is invalid");
  return d;
}

/** discountPct: percent off quantity x rate, before tax ("0" when none). amount: the line value after the discount. */
export type LineInput = { itemId: number; quantity: string; rate: string; amount: string; discountPct?: string };

export function parseLines(fd: FormData): LineInput[] {
  const ids = fd.getAll("line_itemId").map(String);
  const qtys = fd.getAll("line_quantity").map(String);
  const rates = fd.getAll("line_rate").map(String);
  const discounts = fd.getAll("line_discount").map(String);
  if (ids.length > 50) throw new InputError("Too many rows (max 50)");
  const out: LineInput[] = [];
  for (let i = 0; i < ids.length; i++) {
    const itemRaw = (ids[i] ?? "").trim();
    const qRaw = (qtys[i] ?? "").trim();
    const rRaw = (rates[i] ?? "").trim();
    if (!itemRaw && !qRaw && !rRaw) continue;
    const row = i + 1;
    const itemId = Number.parseInt(itemRaw, 10);
    if (!itemRaw || !/^\d+$/.test(itemRaw) || !Number.isFinite(itemId)) throw new InputError(`Row ${row}: choose an item`);
    const q = Number(qRaw);
    if (!qRaw || !Number.isFinite(q) || q <= 0) throw new InputError(`Row ${row}: quantity must be more than 0`);
    if (q > MAX_QTY) throw new InputError(`Row ${row}: quantity is too large`);
    const r = Number(rRaw);
    if (!rRaw || !Number.isFinite(r) || r < 0) throw new InputError(`Row ${row}: rate must be a positive number`);
    if (r > MAX_AMOUNT) throw new InputError(`Row ${row}: rate is too large`);
    const dRaw = (discounts[i] ?? "").trim();
    const dNum = dRaw === "" ? 0 : Number(dRaw);
    if (!Number.isFinite(dNum) || dNum < 0 || dNum > 100) throw new InputError(`Row ${row}: discount must be between 0 and 100%`);
    const discountPct = String(dNum);
    const amount = dNum ? (Math.round(q * r * (1 - dNum / 100) * 100) / 100).toFixed(2) : lineAmount(qRaw, rRaw);
    out.push({ itemId, quantity: qRaw, rate: rRaw, amount, discountPct });
  }
  if (!out.length) throw new InputError("Add at least one item");
  return out;
}

export function linesTotal(lines: LineInput[]): string {
  return sumAmounts(lines.map((l) => l.amount));
}
