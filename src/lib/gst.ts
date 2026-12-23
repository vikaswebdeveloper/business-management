// GST rules shared by entry forms, invoices and returns. Pure functions only (no database), so they run on the
// server and in the browser and can be unit tested.

export const GST_STATES: Record<string, string> = {
  "01": "Jammu and Kashmir",
  "02": "Himachal Pradesh",
  "03": "Punjab",
  "04": "Chandigarh",
  "05": "Uttarakhand",
  "06": "Haryana",
  "07": "Delhi",
  "08": "Rajasthan",
  "09": "Uttar Pradesh",
  "10": "Bihar",
  "11": "Sikkim",
  "12": "Arunachal Pradesh",
  "13": "Nagaland",
  "14": "Manipur",
  "15": "Mizoram",
  "16": "Tripura",
  "17": "Meghalaya",
  "18": "Assam",
  "19": "West Bengal",
  "20": "Jharkhand",
  "21": "Odisha",
  "22": "Chhattisgarh",
  "23": "Madhya Pradesh",
  "24": "Gujarat",
  "26": "Dadra and Nagar Haveli and Daman and Diu",
  "27": "Maharashtra",
  "29": "Karnataka",
  "30": "Goa",
  "31": "Lakshadweep",
  "32": "Kerala",
  "33": "Tamil Nadu",
  "34": "Puducherry",
  "35": "Andaman and Nicobar Islands",
  "36": "Telangana",
  "37": "Andhra Pradesh",
  "38": "Ladakh",
  "97": "Other Territory",
  "96": "Foreign Country",
};

export const GST_RATES = [0, 0.1, 0.25, 1.5, 3, 5, 6, 7.5, 12, 18, 28, 40] as const;

/** REGULAR: charges GST. COMPOSITION: issues a bill of supply, no GST on the bill. UNREGISTERED: no GST at all. */
export type GstScheme = "REGULAR" | "COMPOSITION" | "UNREGISTERED";
export type PartyGstType = "REGULAR" | "COMPOSITION" | "UNREGISTERED" | "CONSUMER" | "SEZ" | "OVERSEAS";
export type Taxability = "TAXABLE" | "EXEMPT" | "NIL" | "NON_GST";

export const PARTY_GST_TYPES: { value: PartyGstType; label: string }[] = [
  { value: "REGULAR", label: "Registered (regular)" },
  { value: "COMPOSITION", label: "Registered (composition)" },
  { value: "UNREGISTERED", label: "Unregistered business" },
  { value: "CONSUMER", label: "Consumer" },
  { value: "SEZ", label: "SEZ unit or developer" },
  { value: "OVERSEAS", label: "Overseas (export or import)" },
];

export const stateName = (code: string | null | undefined) => (code ? (GST_STATES[code] ?? code) : "");

const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const B36 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";

/** The 15th character of a GSTIN is a checksum of the first 14. */
/** State code for a state name (old parties only have the name). */
export function stateCodeOf(name: string | null | undefined): string {
  if (!name) return "";
  const n = name.trim().toLowerCase();
  return Object.entries(GST_STATES).find(([, v]) => v.toLowerCase() === n)?.[0] ?? "";
}

export function gstinCheckDigit(first14: string): string {
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const v = B36.indexOf(first14[i]) * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(v / 36) + (v % 36);
  }
  return B36[(36 - (sum % 36)) % 36];
}

export function normaliseGstin(v: string | null | undefined): string {
  return (v ?? "").replace(/\s+/g, "").toUpperCase();
}

/** Format, state code and checksum. */
export function isValidGstin(v: string | null | undefined): boolean {
  const g = normaliseGstin(v);
  if (!GSTIN_RE.test(g)) return false;
  if (!(g.slice(0, 2) in GST_STATES)) return false;
  return gstinCheckDigit(g.slice(0, 14)) === g[14];
}

/** State code from a GSTIN (its first two digits). */
export const stateFromGstin = (g: string | null | undefined) => (normaliseGstin(g).slice(0, 2) || null);

/** HSN for goods is 4, 6 or 8 digits; SAC for services is 6 digits starting with 99. */
export function isValidHsn(v: string | null | undefined): boolean {
  const s = (v ?? "").trim();
  return /^(\d{4}|\d{6}|\d{8})$/.test(s);
}

export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export type TaxLineInput = {
  quantity: number;
  rate: number;
  gstRate: number;
  cessRate?: number;
  /** the rate already includes GST and cess */
  rateIncludesTax?: boolean;
  taxability?: Taxability;
};

export type TaxLine = { taxable: number; cgst: number; sgst: number; igst: number; cess: number; total: number };

export type BillContext = {
  /** the business's own GST scheme */
  scheme: GstScheme;
  /** the business's state code */
  sellerState: string | null;
  /** where the supply goes; defaults to the seller's state */
  placeOfSupply: string | null;
  /** round the grand total to whole rupees (default true) */
  roundOff?: boolean;
};

export type TaxBill = {
  lines: TaxLine[];
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  cess: number;
  roundOff: number;
  total: number;
  /** IGST applies (supply to another state, SEZ or abroad) */
  interState: boolean;
  /** the business charges GST on this bill (REGULAR scheme) */
  chargesTax: boolean;
};

export function isInterState(sellerState: string | null, placeOfSupply: string | null): boolean {
  if (!sellerState || !placeOfSupply) return false;
  return sellerState !== placeOfSupply;
}

/** Works out the tax for one line. */
export function taxLine(l: TaxLineInput, interState: boolean, chargesTax: boolean): TaxLine {
  const gross = round2(l.quantity * l.rate);
  const taxed = chargesTax && (l.taxability ?? "TAXABLE") === "TAXABLE";
  const rate = taxed ? l.gstRate : 0;
  const cessRate = taxed ? (l.cessRate ?? 0) : 0;
  const taxable = l.rateIncludesTax && (rate || cessRate) ? round2(gross / (1 + (rate + cessRate) / 100)) : gross;
  const cess = round2((taxable * cessRate) / 100);
  let cgst = 0;
  let sgst = 0;
  let igst = 0;
  // CGST and SGST are each charged at half the rate on the taxable value, so they are always equal
  if (interState) igst = round2((taxable * rate) / 100);
  else cgst = sgst = round2((taxable * rate) / 200);
  return { taxable, cgst, sgst, igst, cess, total: round2(taxable + cgst + sgst + igst + cess) };
}

/** Works out a whole bill: every line, the totals, and the round-off to whole rupees. */
export function taxBill(lines: TaxLineInput[], ctx: BillContext): TaxBill {
  const chargesTax = ctx.scheme === "REGULAR";
  const interState = isInterState(ctx.sellerState, ctx.placeOfSupply ?? ctx.sellerState);
  const out = lines.map((l) => taxLine(l, interState, chargesTax));
  const sum = (k: keyof TaxLine) => round2(out.reduce((s, l) => s + l[k], 0));
  const taxable = sum("taxable");
  const cgst = sum("cgst");
  const sgst = sum("sgst");
  const igst = sum("igst");
  const cess = sum("cess");
  const exact = round2(taxable + cgst + sgst + igst + cess);
  const total = ctx.roundOff === false ? exact : Math.round(exact);
  return { lines: out, taxable, cgst, sgst, igst, cess, roundOff: round2(total - exact), total, interState, chargesTax };
}

/** Indian financial year of a date, e.g. "2026-27" for 23 Dec 2026. */
export function financialYear(d: Date): string {
  const y = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1;
  return `${y}-${String((y + 1) % 100).padStart(2, "0")}`;
}

/** First and last day of the financial year that contains d. */
export function financialYearRange(d: Date): { from: Date; to: Date } {
  const y = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1;
  return { from: new Date(y, 3, 1), to: new Date(y + 1, 2, 31) };
}

/** GST invoice numbers may have at most 16 characters: letters, digits, "/" and "-". */
export function formatInvoiceNo(prefix: string, fy: string, seq: number): string {
  const p = (prefix || "INV").replace(/[^A-Za-z0-9/-]/g, "").slice(0, 6);
  return `${p}/${fy.slice(2)}/${String(seq).padStart(4, "0")}`.slice(0, 16);
}

/** "Rupees One Thousand Two Hundred Only", as printed on tax invoices. */
export function amountInWords(n: number): string {
  const ones = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
  const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
  const two = (x: number) => (x < 20 ? ones[x] : `${tens[Math.floor(x / 10)]}${x % 10 ? " " + ones[x % 10] : ""}`);
  const three = (x: number) => (x >= 100 ? `${ones[Math.floor(x / 100)]} Hundred${x % 100 ? " " + two(x % 100) : ""}` : two(x));
  const words = (x: number): string => {
    if (x === 0) return "Zero";
    const parts: string[] = [];
    const crore = Math.floor(x / 1e7);
    const lakh = Math.floor((x % 1e7) / 1e5);
    const thousand = Math.floor((x % 1e5) / 1e3);
    const rest = x % 1e3;
    if (crore) parts.push(`${words(crore)} Crore`);
    if (lakh) parts.push(`${two(lakh)} Lakh`);
    if (thousand) parts.push(`${two(thousand)} Thousand`);
    if (rest) parts.push(three(rest));
    return parts.join(" ");
  };
  const abs = Math.abs(round2(n));
  const rupees = Math.floor(abs);
  const paise = Math.round((abs - rupees) * 100);
  return `Rupees ${words(rupees)}${paise ? ` and ${two(paise)} Paise` : ""} Only`;
}
