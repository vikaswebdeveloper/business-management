// GST filing register: return periods as stored in GstFiling.period, due dates, interest on late payment (section 50),
// late fees (section 47 with the 2021 caps), and amendments of invoices and notes whose GSTR-1 is already filed.
// Pure functions, except markAmendment and assertNotFiled, which take the action's transaction.

import { round2 } from "@/lib/gst";
import { InputError } from "@/lib/validate";
import type { Tx } from "@/lib/action-helpers";

export type ReturnType = "GSTR1" | "GSTR3B" | "IFF" | "GSTR4" | "CMP08" | "GSTR9" | "GSTR9C" | "ITC04";

/** How often a return is filed, which decides the shape of its period code. */
export type Cadence = "month" | "quarter" | "year" | "half";

export const RETURN_TYPES: { value: ReturnType; label: string; cadences: Cadence[] }[] = [
  { value: "GSTR1", label: "GSTR-1", cadences: ["month", "quarter"] },
  { value: "IFF", label: "IFF (invoice furnishing)", cadences: ["month"] },
  { value: "GSTR3B", label: "GSTR-3B", cadences: ["month", "quarter"] },
  { value: "CMP08", label: "CMP-08", cadences: ["quarter"] },
  { value: "GSTR4", label: "GSTR-4 (annual)", cadences: ["year"] },
  { value: "GSTR9", label: "GSTR-9 (annual)", cadences: ["year"] },
  { value: "GSTR9C", label: "GSTR-9C (reconciliation)", cadences: ["year"] },
  { value: "ITC04", label: "ITC-04 (job work)", cadences: ["year", "half"] },
];

export const returnLabel = (t: string) => RETURN_TYPES.find((r) => r.value === t)?.label ?? t;
export const isReturnType = (t: string): t is ReturnType => RETURN_TYPES.some((r) => r.value === t);

const utc = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d));
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAY = 86400000;

// ------------------------------------------------------------------ period codes

/**
 * Period codes:
 * - month "2026-11" (calendar year and month)
 * - quarter "FY2026-27-Q3" (Q1 is April to June)
 * - half year "FY2026-27-H1" (April to September)
 * - year "FY2026-27"
 */
export type PeriodInfo = { code: string; cadence: Cadence; from: Date; to: Date; label: string; fy: string };

const fyText = (y: number) => `${y}-${String((y + 1) % 100).padStart(2, "0")}`;
const fyStartOf = (d: Date) => (d.getUTCMonth() >= 3 ? d.getUTCFullYear() : d.getUTCFullYear() - 1);

export function monthCode(d: Date): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function quarterCode(d: Date): string {
  const y = fyStartOf(d);
  const q = Math.floor(((d.getUTCMonth() + 9) % 12) / 3) + 1;
  return `FY${fyText(y)}-Q${q}`;
}

export function yearCode(d: Date): string {
  return `FY${fyText(fyStartOf(d))}`;
}

export function halfCode(d: Date): string {
  const m = d.getUTCMonth();
  return `${yearCode(d)}-${m >= 3 && m <= 8 ? "H1" : "H2"}`;
}

/** Every period code a date falls in, for checking whether a return covering it is filed. */
export function coveringCodes(d: Date): string[] {
  return [monthCode(d), quarterCode(d), halfCode(d), yearCode(d)];
}

export function parsePeriodCode(code: string): PeriodInfo | null {
  const m = /^(\d{4})-(\d{2})$/.exec(code);
  if (m) {
    const y = Number(m[1]);
    const mo = Number(m[2]);
    if (mo < 1 || mo > 12) return null;
    const from = utc(y, mo - 1, 1);
    return { code, cadence: "month", from, to: utc(y, mo, 0), label: `${MONTHS[mo - 1]} ${y}`, fy: fyText(fyStartOf(from)) };
  }
  const f = /^FY(\d{4})-(\d{2})(?:-(Q[1-4]|H[12]))?$/.exec(code);
  if (!f) return null;
  const y = Number(f[1]);
  if (f[2] !== String((y + 1) % 100).padStart(2, "0")) return null;
  const fy = fyText(y);
  const part = f[3];
  if (!part) return { code, cadence: "year", from: utc(y, 3, 1), to: utc(y + 1, 2, 31), label: `FY ${fy}`, fy };
  if (part.startsWith("H")) {
    const h = Number(part[1]);
    return { code, cadence: "half", from: utc(y, h === 1 ? 3 : 9, 1), to: h === 1 ? utc(y, 8, 30) : utc(y + 1, 2, 31), label: `${h === 1 ? "April to September" : "October to March"}, FY ${fy}`, fy };
  }
  const q = Number(part[1]);
  const start = 3 + (q - 1) * 3;
  const from = utc(y, start, 1);
  const to = utc(y, start + 3, 0);
  return { code, cadence: "quarter", from, to, label: `Quarter ${q} (${MONTHS[start % 12]} to ${MONTHS[(start + 2) % 12]}), FY ${fy}`, fy };
}

/** The period codes offered for a return in one financial year ("2026-27"). */
export function periodChoices(type: ReturnType, fy: string): { value: string; label: string }[] {
  const y = Number(fy.slice(0, 4));
  const cadences = RETURN_TYPES.find((r) => r.value === type)?.cadences ?? ["month"];
  const out: { value: string; label: string }[] = [];
  for (const c of cadences) {
    if (c === "month") {
      for (let i = 0; i < 12; i++) {
        const d = utc(y, 3 + i, 1);
        // IFF is only for the first two months of a quarter
        if (type === "IFF" && i % 3 === 2) continue;
        out.push({ value: monthCode(d), label: parsePeriodCode(monthCode(d))!.label });
      }
    } else if (c === "quarter") for (let q = 1; q <= 4; q++) out.push({ value: `FY${fy}-Q${q}`, label: parsePeriodCode(`FY${fy}-Q${q}`)!.label });
    else if (c === "half") for (const h of ["H1", "H2"]) out.push({ value: `FY${fy}-${h}`, label: parsePeriodCode(`FY${fy}-${h}`)!.label });
    else out.push({ value: `FY${fy}`, label: `FY ${fy}` });
  }
  return out;
}

export function isValidPeriodFor(type: ReturnType, code: string): boolean {
  const p = parsePeriodCode(code);
  if (!p) return false;
  const cadences = RETURN_TYPES.find((r) => r.value === type)?.cadences ?? [];
  if (!cadences.includes(p.cadence)) return false;
  // IFF is filed for the first two months of a quarter only
  if (type === "IFF" && (p.from.getUTCMonth() + 1) % 3 === 0) return false;
  return true;
}

// ------------------------------------------------------------------ due dates

/** The due date of a return for a period (the general dates; the government sometimes extends them). */
export function dueDateOf(type: ReturnType, code: string): Date | null {
  const p = parsePeriodCode(code);
  if (!p) return null;
  const y = p.to.getUTCFullYear();
  const next = p.to.getUTCMonth() + 1;
  switch (type) {
    case "GSTR1":
      return utc(y, next, p.cadence === "quarter" ? 13 : 11);
    case "IFF":
      return utc(y, next, 13);
    case "GSTR3B":
      return utc(y, next, p.cadence === "quarter" ? 22 : 20);
    case "CMP08":
      return utc(y, next, 18);
    case "GSTR4":
      return utc(y, 3, 30);
    case "GSTR9":
    case "GSTR9C":
      return utc(y, 11, 31);
    case "ITC04":
      return p.cadence === "half" && p.to.getUTCMonth() === 8 ? utc(y, 9, 25) : utc(y, 3, 25);
  }
}

/** Whole days after the due date, 0 when on time. */
export function daysLate(due: Date, done: Date): number {
  return Math.max(0, Math.round((done.getTime() - due.getTime()) / DAY));
}

// ------------------------------------------------------------------ interest and late fee

/** Interest on tax paid late (section 50(1)): 18% a year on the tax paid in cash, for each day after the due date. */
export const INTEREST_RATE = 18;

export function lateInterest(cashTax: number, due: Date, paid: Date, ratePct = INTEREST_RATE): number {
  const days = daysLate(due, paid);
  if (cashTax <= 0 || days === 0) return 0;
  return Math.round((cashTax * ratePct * days) / (100 * 365));
}

export type LateFee = { days: number; perDay: number; cap: number; cgst: number; sgst: number; total: number };

const NO_FEE = (days: number): LateFee => ({ days, perDay: 0, cap: 0, cgst: 0, sgst: 0, total: 0 });

/**
 * Late fee for filing a return after its due date, half under CGST and half under SGST (notifications 19, 20 and 7 of
 * 2021 and 7 of 2023):
 * - GSTR-1 and GSTR-3B: Rs 50 a day (Rs 20 for a nil return), capped at Rs 500 for nil returns and otherwise Rs 2,000
 *   (turnover up to Rs 1.5 crore), Rs 5,000 (up to Rs 5 crore) or Rs 10,000.
 * - GSTR-4: Rs 50 a day (Rs 20 nil), capped at Rs 2,000 (Rs 500 nil).
 * - GSTR-9: Rs 50 a day up to Rs 5 crore turnover, Rs 100 up to Rs 20 crore, else Rs 200; capped at 0.04% of the
 *   turnover (0.5% above Rs 20 crore).
 * - IFF, CMP-08, GSTR-9C and ITC-04 carry no separate late fee here.
 */
export function lateFee(type: ReturnType, days: number, opts: { nil?: boolean; turnover?: number } = {}): LateFee {
  if (days <= 0) return NO_FEE(0);
  const turnover = opts.turnover ?? 0;
  let perDay = 0;
  let cap = 0;
  if (type === "GSTR1" || type === "GSTR3B") {
    perDay = opts.nil ? 20 : 50;
    cap = opts.nil ? 500 : turnover <= 1_50_00_000 ? 2000 : turnover <= 5_00_00_000 ? 5000 : 10000;
  } else if (type === "GSTR4") {
    perDay = opts.nil ? 20 : 50;
    cap = opts.nil ? 500 : 2000;
  } else if (type === "GSTR9") {
    perDay = turnover <= 5_00_00_000 ? 50 : turnover <= 20_00_00_000 ? 100 : 200;
    cap = Math.round((turnover * (turnover <= 20_00_00_000 ? 0.04 : 0.5)) / 100);
  } else return NO_FEE(days);
  const total = Math.min(perDay * days, cap);
  const cgst = Math.floor(total / 2);
  return { days, perDay, cap, cgst, sgst: total - cgst, total };
}

// ------------------------------------------------------------------ amendments

/** Returns whose filing locks the invoices and notes of their period. */
const LOCKING: ReturnType[] = ["GSTR1", "IFF"];

type FilingTx = Pick<Tx, "gstFiling">;

/** True when a GSTR-1 (or IFF) covering this date is marked as filed. */
export async function isPeriodFiled(tx: FilingTx, date: Date): Promise<boolean> {
  const f = await tx.gstFiling.findFirst({ where: { returnType: { in: LOCKING }, period: { in: coveringCodes(date) } }, select: { id: true } });
  return !!f;
}

export type InvoiceAmendment = { amendedAt?: Date; originalInvoiceNo?: string | null; originalInvoiceDate?: Date };
export type NoteAmendment = { amendedAt?: Date; originalNoteNo?: string | null; originalNoteDate?: Date };

/**
 * Called before an invoice or note is edited. When the GSTR-1 of its period is filed, the edit is an amendment: the
 * first number and date are kept (for GSTR-1 tables 9A and 9C) and the amendment date decides which later GSTR-1
 * reports it. Returns the fields to save with the edit, or nothing when the period is still open.
 */
export async function markAmendment(tx: Pick<Tx, "gstFiling" | "outgoing">, kind: "outgoing", id: number, today: Date): Promise<InvoiceAmendment>;
export async function markAmendment(tx: Pick<Tx, "gstFiling" | "returnDoc">, kind: "returnDoc", id: number, today: Date): Promise<NoteAmendment>;
export async function markAmendment(
  tx: Pick<Tx, "gstFiling"> & Partial<Pick<Tx, "outgoing" | "returnDoc">>,
  kind: "outgoing" | "returnDoc",
  id: number,
  today: Date,
): Promise<InvoiceAmendment | NoteAmendment> {
  if (kind === "outgoing") {
    const old = await tx.outgoing!.findFirst({ where: { id }, select: { date: true, invoiceNo: true, challanNo: true, originalInvoiceNo: true, originalInvoiceDate: true } });
    if (!old) return {};
    const first = old.originalInvoiceDate ?? old.date;
    if (!(await isPeriodFiled(tx, first))) return {};
    return { amendedAt: today, originalInvoiceNo: old.originalInvoiceNo ?? old.invoiceNo ?? old.challanNo, originalInvoiceDate: first };
  }
  const old = await tx.returnDoc!.findFirst({ where: { id }, select: { date: true, noteNo: true, direction: true, originalNoteNo: true, originalNoteDate: true } });
  // only credit notes to clients are reported in GSTR-1; debit notes to suppliers are not
  if (!old || old.direction !== "FROM_CLIENT") return {};
  const first = old.originalNoteDate ?? old.date;
  if (!(await isPeriodFiled(tx, first))) return {};
  return { amendedAt: today, originalNoteNo: old.originalNoteNo ?? old.noteNo, originalNoteDate: first };
}

/**
 * Deleting or cancelling an invoice or credit note already reported in a filed GSTR-1 would leave the return wrong.
 * It must be amended or reversed with a credit note instead.
 */
export async function assertNotFiled(tx: Pick<Tx, "gstFiling" | "outgoing" | "returnDoc">, kind: "outgoing" | "returnDoc", id: number, action: "delete" | "cancel"): Promise<void> {
  const row =
    kind === "outgoing"
      ? await tx.outgoing.findFirst({ where: { id }, select: { date: true, originalInvoiceDate: true } }).then((r) => (r ? (r.originalInvoiceDate ?? r.date) : null))
      : await tx.returnDoc.findFirst({ where: { id, direction: "FROM_CLIENT" }, select: { date: true, originalNoteDate: true } }).then((r) => (r ? (r.originalNoteDate ?? r.date) : null));
  if (!row || !(await isPeriodFiled(tx, row))) return;
  const verb = action === "delete" ? "deleted" : "cancelled";
  throw new InputError(
    kind === "outgoing"
      ? `This invoice is in a period whose GSTR-1 is filed, so it cannot be ${verb}. Issue a credit note, or edit it to report an amendment.`
      : `This credit note is in a period whose GSTR-1 is filed, so it cannot be ${verb}. Edit it to report an amendment instead.`,
  );
}

/** Money with two decimals, for the forms (amounts typed as text). */
export function moneyInput(v: FormDataEntryValue | null): number {
  const n = Number(String(v ?? "").replace(/,/g, "").trim() || 0);
  if (!Number.isFinite(n) || n < 0 || n > 1e12) throw new InputError("Amounts must be zero or more");
  return round2(n);
}
