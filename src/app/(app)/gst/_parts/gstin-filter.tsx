import "server-only";
import { getBusiness } from "@/lib/queries";
import { gstinOptions } from "@/lib/branches";
import { activeBranches, selectedGstin } from "@/lib/branches-server";
import { GstinPicker } from "@/components/forms/gstin-controls";

/** GSTIN choice for the GST returns pages. Renders nothing for a business with one GSTIN (almost all of them). */
export async function GstinFilter() {
  const [branches, business, { sel }] = await Promise.all([activeBranches(), getBusiness(), selectedGstin()]);
  if (!branches.length) return null;
  return <GstinPicker options={gstinOptions(business.gstin, branches)} value={sel === "main" || sel === "all" ? "main" : String(sel)} />;
}
