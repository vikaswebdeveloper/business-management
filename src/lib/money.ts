// Money maths shared by server and browser. All amounts are handled in whole paise.

export type Num = string | number | { toString(): string };

function toNumber(v: Num): number {
  const n = typeof v === "number" ? v : Number(String(v).trim());
  return Number.isFinite(n) ? n : 0;
}

/** exact line amount = qty x rate, rounded to 2 decimals (no float drift) */
export function lineAmount(qty: Num, rate: Num): string {
  const q = Math.round(toNumber(qty) * 1000);
  const r = Math.round(toNumber(rate) * 100);
  const paise = Math.round((q * r) / 1000);
  return fromPaise(paise);
}

export function toPaise(v: Num): number {
  return Math.round(toNumber(v) * 100);
}

export function fromPaise(paise: number): string {
  const neg = paise < 0;
  const abs = Math.abs(Math.round(paise));
  const whole = Math.floor(abs / 100);
  const frac = String(abs % 100).padStart(2, "0");
  return `${neg ? "-" : ""}${whole}.${frac}`;
}

export function sumAmounts(lines: Num[]): string {
  let total = 0;
  for (const l of lines) total += toPaise(l);
  return fromPaise(total);
}

const inr0 = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0, minimumFractionDigits: 0 });
const inr2 = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2, minimumFractionDigits: 2 });

/** Indian rupee, no decimals: ₹27,38,388 */
export function money(v: Num | null | undefined): string {
  const n = toNumber(v ?? 0);
  const r = Math.round(n);
  return `${r < 0 ? "-" : ""}₹${inr0.format(Math.abs(r))}`;
}

/** Indian rupee with paise: ₹28,815.20 */
export function money2(v: Num | null | undefined): string {
  const n = toNumber(v ?? 0);
  const r = Math.round(n * 100) / 100;
  return `${r < 0 ? "-" : ""}₹${inr2.format(Math.abs(r))}`;
}

/** compact: ₹4.5L, ₹80K, ₹1.2Cr */
export function moneyCompact(v: Num | null | undefined): string {
  const n = toNumber(v ?? 0);
  const a = Math.abs(n);
  const sign = n < 0 ? "-" : "";
  const trim = (x: number) => String(Math.round(x * 10) / 10).replace(/\.0$/, "");
  if (a >= 1e7) return `${sign}₹${trim(a / 1e7)}Cr`;
  if (a >= 1e5) return `${sign}₹${trim(a / 1e5)}L`;
  if (a >= 1e3) return `${sign}₹${trim(a / 1e3)}K`;
  return `${sign}₹${Math.round(a)}`;
}

/** quantities: up to 2 decimals */
export function qty(v: Num | null | undefined): string {
  const n = toNumber(v ?? 0);
  return new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2, minimumFractionDigits: 0 }).format(n);
}

const ONES = [
  "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve",
  "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen",
];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

function below100(n: number): string {
  if (n < 20) return ONES[n];
  return TENS[Math.floor(n / 10)] + (n % 10 ? ` ${ONES[n % 10]}` : "");
}
function below1000(n: number): string {
  const h = Math.floor(n / 100);
  const r = n % 100;
  return [h ? `${ONES[h]} Hundred` : "", r ? below100(r) : ""].filter(Boolean).join(" ");
}
function wholeWords(n: number): string {
  if (n === 0) return "Zero";
  const parts: string[] = [];
  const crore = Math.floor(n / 1e7);
  const lakh = Math.floor((n % 1e7) / 1e5);
  const thousand = Math.floor((n % 1e5) / 1e3);
  const rest = n % 1e3;
  if (crore) parts.push(`${wholeWords(crore)} Crore`);
  if (lakh) parts.push(`${below100(lakh)} Lakh`);
  if (thousand) parts.push(`${below100(thousand)} Thousand`);
  if (rest) parts.push(below1000(rest));
  return parts.join(" ");
}

/** Indian system: "Rupees One Lakh Twenty Five Thousand Fifty Only" */
export function amountInWords(v: Num): string {
  const paiseTotal = Math.round(Math.abs(toNumber(v)) * 100);
  const rupees = Math.floor(paiseTotal / 100);
  const paise = paiseTotal % 100;
  let s = `Rupees ${wholeWords(rupees)}`;
  if (paise) s += ` and ${below100(paise)} Paise`;
  return `${s} Only`;
}
