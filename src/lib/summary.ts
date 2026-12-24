import "server-only";
import { db } from "@/lib/db";
import { addDays, addMonths, parseISODate, startOfMonth, todayDate, toISODate, utc, type DateRange } from "@/lib/dates";
import { dateFilter } from "@/lib/filters";
import { getExpenseByCategory, getSummary, num } from "@/lib/queries";
import type { SP } from "@/lib/paginate";

export type SummaryParams = { mode: "day" | "month"; date: Date; range: DateRange; prev: string; next: string; label: string };

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** The most recent day (up to today) that has a purchase or a delivery. Used when a day with no entries would open as all zeros. */
export async function latestActiveDay(): Promise<Date | null> {
  const today = todayDate();
  const [o, i] = await Promise.all([
    db.outgoing.findFirst({ where: { date: { lte: today } }, orderBy: { date: "desc" }, select: { date: true } }),
    db.incoming.findFirst({ where: { date: { lte: today } }, orderBy: { date: "desc" }, select: { date: true } }),
  ]);
  const dates = [o?.date, i?.date].filter((d): d is Date => !!d);
  return dates.length ? new Date(Math.max(...dates.map((d) => d.getTime()))) : null;
}

/** With no date in the link, a day view opens on today, or on the latest active day when today has no entries yet. */
export async function withDefaultDay(sp: SP): Promise<SP> {
  if (sp.date || sp.mode === "month") return sp;
  // the latest day up to today with a sale or purchase: today itself when today has entries
  const last = await latestActiveDay();
  if (!last || last.getTime() === todayDate().getTime()) return sp;
  return { ...sp, date: toISODate(last) };
}

/**
 * The report for the period in the link, in one database round trip in the usual case: when no date is given, today's
 * report is fetched at the same time as the latest active day, and only fetched again for an earlier day when today
 * has no entries yet.
 */
export async function getDefaultedReport(raw: SP) {
  if (raw.date || raw.mode === "month") {
    const p = summaryParams(raw);
    return { sp: raw, p, report: await getPeriodReport(p.range) };
  }
  const todayParams = summaryParams(raw);
  const [last, todayReport] = await Promise.all([latestActiveDay(), getPeriodReport(todayParams.range)]);
  if (!last || last.getTime() === todayParams.date.getTime()) return { sp: raw, p: todayParams, report: todayReport };
  const sp = { ...raw, date: toISODate(last) };
  const p = summaryParams(sp);
  return { sp, p, report: await getPeriodReport(p.range) };
}

export function summaryParams(sp: SP): SummaryParams {
  const raw = Array.isArray(sp.date) ? sp.date[0] : sp.date;
  const mode = sp.mode === "month" ? "month" : "day";
  const d = parseISODate(raw) ?? todayDate();
  if (mode === "month") {
    const from = startOfMonth(d);
    const to = utc(from.getUTCFullYear(), from.getUTCMonth() + 1, 0);
    return {
      mode,
      date: from,
      range: { from, to },
      prev: toISODate(addMonths(from, -1)),
      next: toISODate(addMonths(from, 1)),
      label: `${MONTHS[from.getUTCMonth()]} ${from.getUTCFullYear()}`,
    };
  }
  return {
    mode,
    date: d,
    range: { from: d, to: d },
    prev: toISODate(addDays(d, -1)),
    next: toISODate(addDays(d, 1)),
    label: new Intl.DateTimeFormat("en-IN", { dateStyle: "full", timeZone: "UTC" }).format(d),
  };
}

export async function getPeriodReport(range: DateRange) {
  const where = { date: dateFilter(range) };
  const [summary, out, inc, expenses, staff, payIn, payOut] = await Promise.all([
    getSummary(range),
    db.outgoing.findMany({ where, orderBy: [{ date: "asc" }, { id: "asc" }], take: 300, include: { party: true, lines: { include: { item: true } } } }),
    db.incoming.findMany({ where, orderBy: [{ date: "asc" }, { id: "asc" }], take: 300, include: { party: true, lines: { include: { item: true } } } }),
    getExpenseByCategory(range, false),
    // advances are money staff owe back, not an expense
    db.staffPayment.aggregate({ where: { ...where, kind: { not: "ADVANCE" } }, _sum: { amount: true }, _count: true }),
    db.payment.aggregate({ where: { ...where, direction: "IN", chequeStatus: { not: "BOUNCED" } }, _sum: { amount: true }, _count: true }),
    db.payment.aggregate({ where: { ...where, direction: "OUT", chequeStatus: { not: "BOUNCED" } }, _sum: { amount: true }, _count: true }),
  ]);
  const trips = [
    ...out.map((o) => ({ kind: "OUT" as const, id: o.id, date: o.date, party: o.party.name, truckNo: o.truckNo, driverName: o.driverName, from: o.fromPlace, to: o.toPlace, amount: num(o.amount), lines: o.lines })),
    ...inc.map((o) => ({ kind: "IN" as const, id: o.id, date: o.date, party: o.party.name, truckNo: o.truckNo, driverName: o.driverName, from: o.fromPlace, to: o.toPlace, amount: num(o.amount) + num(o.freight), lines: o.lines })),
  ].sort((a, b) => a.date.getTime() - b.date.getTime());
  return {
    summary,
    trips,
    expenses,
    staff: { total: num(staff._sum.amount), count: staff._count },
    payIn: { total: num(payIn._sum.amount), count: payIn._count },
    payOut: { total: num(payOut._sum.amount), count: payOut._count },
  };
}
