import { GST_STATES, isValidGstin, normaliseGstin, stateFromGstin } from "@/lib/gst";

// More than one GST registration in one business: a branch in another state, or a second GSTIN in the same state.
// Every sale, purchase, note, expense and advance can belong to a branch (branchId); null means the business's main
// GSTIN from the business settings. GST returns are filed per GSTIN, so every return is worked out for one of them.
// Pure functions only (used by forms, actions, reports and tests).

export type BranchRow = {
  id: number;
  name: string;
  gstin: string;
  stateCode: string;
  address: string | null;
  city: string | null;
  pincode: string | null;
  invoicePrefix: string | null;
  active: boolean;
};

export type BranchInput = { name: string; gstin: string; address: string | null; city: string | null; pincode: string | null; invoicePrefix: string };

/** Which GSTIN a return or filter is for: the main one, one branch, or every GSTIN together. */
export type GstinSel = "main" | number | "all";

/** Prefixes kept for credit and debit notes of the main GSTIN. */
const RESERVED = new Set(["CN", "DN"]);

/** An invoice prefix: letters, digits, "/" and "-", at most 6 characters (the invoice number may have 16 in all). */
export function cleanPrefix(v: string | null | undefined): string {
  return (v ?? "").replace(/[^A-Za-z0-9/-]/g, "").toUpperCase().slice(0, 6);
}

/**
 * Checks a branch typed into the form. Returns the cleaned branch, or the reason it cannot be saved.
 * - the GSTIN must be valid, and differ from the main GSTIN and from the other branches
 * - the invoice prefix must differ from the main prefix and the other branches, so each GSTIN has its own series
 */
export function checkBranch(
  input: { name?: string | null; gstin?: string | null; address?: string | null; city?: string | null; pincode?: string | null; invoicePrefix?: string | null },
  others: { mainGstin: string; mainPrefix: string; branches: Pick<BranchRow, "id" | "gstin" | "invoicePrefix">[]; id?: number | null },
): { ok: true; value: BranchInput & { stateCode: string } } | { ok: false; error: string } {
  const name = (input.name ?? "").trim();
  if (!name) return { ok: false, error: "Name is required" };
  if (name.length > 100) return { ok: false, error: "Keep the name under 100 characters" };
  const gstin = normaliseGstin(input.gstin);
  if (!isValidGstin(gstin)) return { ok: false, error: "GSTIN is not valid: check the 15 characters" };
  const stateCode = stateFromGstin(gstin) ?? "";
  if (!(stateCode in GST_STATES)) return { ok: false, error: "GSTIN has an unknown state code" };
  const rest = others.branches.filter((b) => b.id !== others.id);
  if (gstin === normaliseGstin(others.mainGstin)) return { ok: false, error: "This is the main GSTIN of the business (Settings, Business)" };
  if (rest.some((b) => normaliseGstin(b.gstin) === gstin)) return { ok: false, error: "This GSTIN is already added" };
  const invoicePrefix = cleanPrefix(input.invoicePrefix) || defaultPrefix(stateCode, rest.map((b) => cleanPrefix(b.invoicePrefix)));
  if (RESERVED.has(invoicePrefix)) return { ok: false, error: "CN and DN are used for credit and debit notes: pick another prefix" };
  if (invoicePrefix === cleanPrefix(others.mainPrefix || "INV")) return { ok: false, error: "Use a different invoice prefix from the main GSTIN, so each GSTIN has its own series" };
  if (rest.some((b) => cleanPrefix(b.invoicePrefix) === invoicePrefix)) return { ok: false, error: "Another GSTIN already uses this invoice prefix" };
  const pincode = (input.pincode ?? "").trim() || null;
  if (pincode && !/^\d{6}$/.test(pincode)) return { ok: false, error: "PIN code must have 6 digits" };
  const text = (v: string | null | undefined, max: number) => {
    const t = (v ?? "").trim();
    return t ? t.slice(0, max) : null;
  };
  return { ok: true, value: { name, gstin, stateCode, address: text(input.address, 300), city: text(input.city, 100), pincode, invoicePrefix } };
}

/** "B" + state code (e.g. B27), with a number added when it is taken. */
export function defaultPrefix(stateCode: string, taken: string[]): string {
  const base = `B${stateCode}`;
  if (!taken.includes(base)) return base;
  for (let i = 2; i < 100; i++) if (!taken.includes(`${base}${i}`)) return `${base}${i}`;
  return base;
}

/**
 * Prefix of the number series for a branch document. Invoices use the branch prefix; credit and debit notes add C or D
 * to it (at most 6 characters), so every GSTIN has its own series of each.
 */
export function branchDocPrefix(kind: "invoice" | "credit" | "debit", branch: Pick<BranchRow, "id" | "invoicePrefix" | "stateCode">): string {
  const p = cleanPrefix(branch.invoicePrefix) || `B${branch.stateCode}`;
  if (kind === "invoice") return p;
  return `${p.slice(0, 5)}${kind === "credit" ? "C" : "D"}`;
}

/** Where filter for the entries of one GSTIN ({} for every GSTIN). Works for sales, purchases, notes, expenses, payments. */
export function gstinWhere(sel: GstinSel): { branchId?: number | null } {
  if (sel === "all") return {};
  return { branchId: sel === "main" ? null : sel };
}

/** The GSTIN choice from a form field, a cookie or the address: "main", "all" or a branch id. */
export function parseGstinSel(v: string | null | undefined, allowAll = false): GstinSel {
  const t = (v ?? "").trim();
  if (allowAll && t === "all") return "all";
  if (/^\d{1,9}$/.test(t) && Number(t) > 0) return Number(t);
  return "main";
}

/** The seller details of a document: the branch's when it has one, otherwise the business's own. */
export function sellerOf<B extends { gstin: string; gstState: string; address?: string | null }>(
  business: B,
  branch: Pick<BranchRow, "gstin" | "stateCode" | "address" | "city" | "pincode" | "name"> | null | undefined,
): B & { branchName: string | null } {
  if (!branch) return { ...business, branchName: null };
  const address = [branch.address, branch.city, branch.pincode].filter(Boolean).join(", ") || business.address || "";
  return { ...business, gstin: branch.gstin, gstState: branch.stateCode, address, branchName: branch.name } as B & { branchName: string | null };
}

/** Choices for a GSTIN select: the main GSTIN first, then the active branches. */
export function gstinOptions(mainGstin: string, branches: Pick<BranchRow, "id" | "name" | "gstin" | "active">[]): { value: string; label: string }[] {
  const main = normaliseGstin(mainGstin);
  return [
    { value: "main", label: main ? `Main GSTIN ${main}` : "Main GSTIN" },
    ...branches.filter((b) => b.active).map((b) => ({ value: String(b.id), label: `${b.name} ${b.gstin}` })),
  ];
}
