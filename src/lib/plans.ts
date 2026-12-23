// Plans and subscription rules. Plain module (no server-only imports) so tests can use it.

export type Plan = {
  code: string;
  name: string;
  businesses: number;
  months: number;
  /** price in paise (1 rupee = 100 paise): money is always whole numbers */
  pricePaise: number;
};

/** Prices are set here, on the server. A price sent from the browser is never used. */
export const PLANS: readonly Plan[] = [
  { code: "S1M", name: "1 business, monthly", businesses: 1, months: 1, pricePaise: 500_00 },
  { code: "S1Y", name: "1 business, yearly", businesses: 1, months: 12, pricePaise: 5_000_00 },
  { code: "S5M", name: "5 businesses, monthly", businesses: 5, months: 1, pricePaise: 2_000_00 },
  { code: "S5Y", name: "5 businesses, yearly", businesses: 5, months: 12, pricePaise: 20_000_00 },
];

export const GRACE_DAYS = 7;
const DAY = 86_400_000;

export const planByCode = (code: unknown): Plan | undefined => PLANS.find((p) => p.code === code);

/** "₹5,000" from paise. */
export const rupeesText = (paise: number) => `₹${(paise / 100).toLocaleString("en-IN")}`;

/** Adds calendar months in UTC, clamping to the last day (31 Jan + 1 month = 28/29 Feb). */
export function addMonths(from: Date, months: number): Date {
  const d = new Date(from.getTime());
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d;
}

/**
 * NONE    never paid: nothing can be used yet
 * ACTIVE  paid and running: everything works
 * GRACE   ended less than GRACE_DAYS ago: data can be seen but not changed
 * LOCKED  ended longer ago: business logins are closed, only the administrator can open Billing. Nothing is deleted.
 */
export type SubscriptionState = "NONE" | "ACTIVE" | "GRACE" | "LOCKED";

export function subscriptionState(paidUntil: Date | null | undefined, now = new Date()): SubscriptionState {
  if (!paidUntil) return "NONE";
  if (paidUntil.getTime() > now.getTime()) return "ACTIVE";
  if (now.getTime() - paidUntil.getTime() < GRACE_DAYS * DAY) return "GRACE";
  return "LOCKED";
}

export function graceEnds(paidUntil: Date): Date {
  return new Date(paidUntil.getTime() + GRACE_DAYS * DAY);
}

/** Whole days left (rounded up) until the plan ends; 0 or less once ended. */
export function daysLeft(paidUntil: Date, now = new Date()): number {
  return Math.ceil((paidUntil.getTime() - now.getTime()) / DAY);
}

/** Start and end of the period a new purchase adds. A purchase made while the plan still runs is added after it. */
export function nextPeriod(paidUntil: Date | null | undefined, plan: Plan, now = new Date()) {
  const start = paidUntil && paidUntil.getTime() > now.getTime() ? paidUntil : now;
  return { start, end: addMonths(start, plan.months) };
}

/**
 * The first purchase may be any plan. After that the customer renews the pack they have (monthly or yearly);
 * a bigger or smaller pack, or renewing a custom plan, is arranged through support by the platform owner.
 */
export function mayBuy(plan: Plan, current: { planCode: string | null | undefined }): boolean {
  if (!current.planCode) return true;
  const owned = planByCode(current.planCode);
  return !!owned && owned.businesses === plan.businesses;
}
