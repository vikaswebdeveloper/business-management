import type { Prisma } from "@/generated/prisma/client";
import type { DateRange } from "@/lib/dates";
import type { SP } from "@/lib/paginate";
import { locPartyWhere, readLoc } from "@/lib/location-filter";

function s(sp: SP, key: string): string | undefined {
  const v = sp[key];
  const x = Array.isArray(v) ? v[0] : v;
  return x && x.trim() ? x.trim() : undefined;
}
function n(sp: SP, key: string): number | undefined {
  const v = s(sp, key);
  if (!v) return undefined;
  const x = Number.parseInt(v, 10);
  return Number.isFinite(x) ? x : undefined;
}

const has = (v: string) => ({ contains: v, mode: "insensitive" as const });

/** the Location filter (?loc=): a condition on the entry's party */
function loc(sp: SP): { party: Prisma.PartyWhereInput } | Record<string, never> {
  const w = locPartyWhere(readLoc(sp.loc));
  return w ? { party: w } : {};
}

export const dateFilter = (r: DateRange) => ({ gte: r.from, lte: r.to });

/** bounced cheques never count anywhere */
export const notBounced = { chequeStatus: { not: "BOUNCED" } } as const;

export function incomingWhere(sp: SP, r: DateRange): Prisma.IncomingWhereInput {
  const q = s(sp, "q");
  const party = n(sp, "party");
  const item = n(sp, "item");
  const type = n(sp, "type");
  return {
    date: dateFilter(r),
    ...(party ? { partyId: party } : {}),
    ...loc(sp),
    ...(type ? { typeId: type } : {}),
    ...(item ? { lines: { some: { itemId: item } } } : {}),
    ...(q
      ? {
          OR: [
            { truckNo: has(q) },
            { driverName: has(q) },
            { fromPlace: has(q) },
            { toPlace: has(q) },
            { billNo: has(q) },
            { note: has(q) },
            { party: { name: has(q) } },
            { lines: { some: { item: { name: has(q) } } } },
          ],
        }
      : {}),
  };
}

export function outgoingWhere(sp: SP, r: DateRange): Prisma.OutgoingWhereInput {
  const q = s(sp, "q");
  const party = n(sp, "party");
  const item = n(sp, "item");
  const type = n(sp, "type");
  const status = s(sp, "status");
  return {
    date: dateFilter(r),
    ...(party ? { partyId: party } : {}),
    ...loc(sp),
    ...(type ? { typeId: type } : {}),
    ...(status === "DELIVERED" || status === "PENDING" ? { status } : {}),
    ...(item ? { lines: { some: { itemId: item } } } : {}),
    ...(q
      ? {
          OR: [
            { truckNo: has(q) },
            { driverName: has(q) },
            { fromPlace: has(q) },
            { toPlace: has(q) },
            { challanNo: has(q) },
            { note: has(q) },
            { party: { name: has(q) } },
            { lines: { some: { item: { name: has(q) } } } },
          ],
        }
      : {}),
  };
}

export function paymentWhere(sp: SP, r: DateRange): Prisma.PaymentWhereInput {
  const q = s(sp, "q");
  const dir = s(sp, "dir");
  const party = n(sp, "party");
  const mode = n(sp, "mode");
  const term = n(sp, "term");
  const cheque = s(sp, "cheque");
  return {
    date: dateFilter(r),
    ...(dir === "IN" || dir === "OUT" ? { direction: dir } : {}),
    ...(party ? { partyId: party } : {}),
    ...loc(sp),
    ...(mode ? { modeId: mode } : {}),
    ...(term ? { termId: term } : {}),
    ...(cheque === "ANY" ? { chequeNo: { not: null } } : {}),
    ...(cheque === "PENDING" || cheque === "CLEARED" || cheque === "BOUNCED" ? { chequeStatus: cheque } : {}),
    ...(q
      ? {
          OR: [
            { reference: has(q) },
            { note: has(q) },
            { chequeNo: has(q) },
            { bankName: has(q) },
            { party: { name: has(q) } },
          ],
        }
      : {}),
  };
}

export function expenseWhere(sp: SP, r: DateRange): Prisma.ExpenseWhereInput {
  const q = s(sp, "q");
  const category = n(sp, "category");
  const mode = n(sp, "mode");
  return {
    date: dateFilter(r),
    ...(category ? { categoryId: category } : {}),
    ...(mode ? { modeId: mode } : {}),
    ...(q ? { OR: [{ paidTo: has(q) }, { note: has(q) }, { category: { name: has(q) } }] } : {}),
  };
}

export function staffPaymentWhere(sp: SP, r: DateRange): Prisma.StaffPaymentWhereInput {
  const q = s(sp, "q");
  const staff = n(sp, "staff");
  const kind = s(sp, "kind");
  return {
    date: dateFilter(r),
    ...(staff ? { staffId: staff } : {}),
    ...(kind && ["SALARY", "WAGE", "ADVANCE", "BONUS"].includes(kind) ? { kind } : {}),
    ...(q ? { OR: [{ note: has(q) }, { staff: { name: has(q) } }] } : {}),
  };
}

export function returnWhere(sp: SP, r: DateRange): Prisma.ReturnDocWhereInput {
  const q = s(sp, "q");
  const dir = s(sp, "dir");
  const party = n(sp, "party");
  const item = n(sp, "item");
  return {
    date: dateFilter(r),
    ...(dir === "FROM_CLIENT" || dir === "TO_SUPPLIER" ? { direction: dir } : {}),
    ...(party ? { partyId: party } : {}),
    ...loc(sp),
    ...(item ? { lines: { some: { itemId: item } } } : {}),
    ...(q
      ? {
          OR: [
            { reference: has(q) },
            { reason: has(q) },
            { note: has(q) },
            { party: { name: has(q) } },
            { lines: { some: { item: { name: has(q) } } } },
          ],
        }
      : {}),
  };
}

export function adjustmentWhere(sp: SP, r: DateRange): Prisma.StockAdjustmentWhereInput {
  const q = s(sp, "q");
  const item = n(sp, "item");
  const reason = s(sp, "reason");
  return {
    date: dateFilter(r),
    ...(item ? { itemId: item } : {}),
    ...(reason && ["DAMAGE", "SHORTAGE", "EXCESS", "CORRECTION"].includes(reason) ? { reason } : {}),
    ...(q ? { OR: [{ note: has(q) }, { item: { name: has(q) } }] } : {}),
  };
}

export function ledgerFilters(sp: SP) {
  return {
    type: s(sp, "type") === "supplier" ? ("SUPPLIER" as const) : ("CLIENT" as const),
    q: s(sp, "q")?.toLowerCase(),
    balance: s(sp, "balance") as "due" | "advance" | "settled" | undefined,
    loc: readLoc(sp.loc),
  };
}

export { s as strParam, n as intParam };
