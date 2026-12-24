import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { db } from "@/lib/db";
import type { Tx } from "@/lib/action-helpers";
import { InputError } from "@/lib/validate";
import { docBase, nextDocNo, nextSeq } from "@/lib/gst-server";
import { withCancelled } from "@/lib/tenant";
import { branchDocPrefix, parseGstinSel, type BranchRow, type GstinSel } from "@/lib/branches";

/** Cookie that remembers which GSTIN the GST returns pages show. */
export const GSTIN_COOKIE = "gst-gstin";

const SELECT = { id: true, name: true, gstin: true, stateCode: true, address: true, city: true, pincode: true, invoicePrefix: true, active: true } as const;

/** Active branches (extra GSTINs) of the current business, by name. Empty for most businesses. */
export const activeBranches = cache(async (): Promise<BranchRow[]> => db.branch.findMany({ where: { active: true }, select: SELECT, orderBy: { name: "asc" } }));

/** Every branch, active or not (settings page). */
export const allBranches = cache(async (): Promise<BranchRow[]> => db.branch.findMany({ select: SELECT, orderBy: [{ active: "desc" }, { name: "asc" }] }));

/**
 * The GSTIN the GST returns pages show, from the cookie. Falls back to the main GSTIN when the cookie names a branch
 * that is gone or inactive, so a return is never silently empty.
 */
export const selectedGstin = cache(async (): Promise<{ sel: GstinSel; branch: BranchRow | null }> => {
  const raw = (await cookies()).get(GSTIN_COOKIE)?.value;
  const sel = parseGstinSel(raw);
  if (sel === "main" || sel === "all") return { sel: "main", branch: null };
  const branch = (await activeBranches()).find((b) => b.id === sel) ?? null;
  return branch ? { sel, branch } : { sel: "main", branch: null };
});

/**
 * The branch an entry form picked ("branchId" field). Empty or "main" means the main GSTIN (null). The branch must
 * belong to this business and be active, otherwise the save is refused.
 */
export async function branchFromForm(tx: Tx, fd: FormData): Promise<BranchRow | null> {
  const sel = parseGstinSel(typeof fd.get("branchId") === "string" ? (fd.get("branchId") as string) : null);
  if (sel === "main" || sel === "all") return null;
  const b = await tx.branch.findFirst({ where: { id: sel, active: true }, select: SELECT });
  if (!b) throw new InputError("The selected GSTIN is not valid");
  return b;
}

/** A branch by id (for printing a document of that branch); null when the id is empty or not found. */
export async function branchById(id: number | null | undefined): Promise<BranchRow | null> {
  if (!id) return null;
  return db.branch.findFirst({ where: { id }, select: SELECT });
}

/**
 * Next invoice, credit note or debit note number of a branch, per financial year (e.g. B27/26-27/0001). Same lock as
 * the main series (one per business and kind), so two saves at the same moment take turns; branch prefixes are
 * unique per business, so the series never mix.
 */
export async function nextBranchDocNo(tx: Tx, kind: "invoice" | "credit" | "debit", businessId: number, date: Date, branch: Pick<BranchRow, "id" | "invoicePrefix" | "stateCode">): Promise<string> {
  const lockKind = kind === "invoice" ? 1 : kind === "credit" ? 2 : 3;
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(${businessId}::int, ${lockKind}::int)`;
  const base = docBase(branchDocPrefix(kind, branch), date);
  const existing =
    kind === "invoice"
      ? (await tx.outgoing.findMany({ where: withCancelled({ invoiceNo: { startsWith: base } }), select: { invoiceNo: true } })).map((r) => r.invoiceNo)
      : (await tx.returnDoc.findMany({ where: { noteNo: { startsWith: base } }, select: { noteNo: true } })).map((r) => r.noteNo);
  return `${base}${String(nextSeq(existing, base)).padStart(4, "0")}`;
}

/** Next document number: the branch's own series when the entry has a branch, otherwise the main series. */
export async function docNoFor(
  tx: Tx,
  kind: "invoice" | "credit" | "debit",
  businessId: number,
  date: Date,
  mainPrefix: string | undefined,
  branch: Pick<BranchRow, "id" | "invoicePrefix" | "stateCode"> | null,
): Promise<string> {
  if (branch) return nextBranchDocNo(tx, kind, businessId, date, branch);
  return nextDocNo(tx, kind, businessId, date, mainPrefix);
}

/** A numbered invoice or note belongs to its GSTIN's series for good: its GSTIN cannot change when it is edited. */
export function assertSameGstin(numbered: string | null | undefined, oldBranchId: number | null | undefined, branch: { id: number } | null): void {
  if (numbered && (oldBranchId ?? null) !== (branch?.id ?? null)) {
    throw new InputError("The GSTIN of a numbered invoice or note cannot change. Cancel it (or issue a note) and make a new one under the other GSTIN.");
  }
}
