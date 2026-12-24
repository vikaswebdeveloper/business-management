import "server-only";
import { getBusiness } from "@/lib/queries";
import { gstinOptions } from "@/lib/branches";
import { activeBranches } from "@/lib/branches-server";
import { GstinField } from "@/components/forms/gstin-controls";

/**
 * "GSTIN" select for an entry form (sale, purchase, return, expense). Renders nothing unless the business has extra
 * GSTINs (src/lib/branches.ts). `row` is the entry being edited, if any: its branchId is preselected.
 */
export async function GstinSelect({ row }: { row?: unknown }) {
  const branches = await activeBranches();
  if (!branches.length) return null;
  const business = await getBusiness();
  const current = (row as { branchId?: number | null } | null | undefined)?.branchId;
  const options = gstinOptions(business.gstin, branches);
  // a stopped branch stays selectable on its own old entries
  const value = current && options.some((o) => o.value === String(current)) ? String(current) : "main";
  const states: Record<string, string | null> = { main: business.gstState || (business.gstin ? business.gstin.slice(0, 2) : null) };
  for (const b of branches) states[String(b.id)] = b.stateCode;
  return <GstinField options={options} defaultValue={value} states={states} />;
}
