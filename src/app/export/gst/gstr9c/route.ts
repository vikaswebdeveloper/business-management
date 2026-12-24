import type { NextRequest } from "next/server";
import { connection } from "next/server";
import { addSheet, newWorkbook, workbookResponse } from "@/lib/excel";
import { todayDate } from "@/lib/dates";
import { periodFromSearch } from "@/lib/gst-math";
import { gstContext } from "@/lib/gst-reports";
import { loadYear } from "@/lib/gst-round2";
import { gstDownloadGuard } from "@/lib/gst-download";

/** GSTR-9C reconciliation worksheet for the financial year in the address. */
export async function GET(req: NextRequest) {
  await connection();
  const denied = await gstDownloadGuard();
  if (denied) return denied;
  const sp: Record<string, string> = {};
  req.nextUrl.searchParams.forEach((v, k) => {
    sp[k] = v;
  });
  const { fy } = periodFromSearch(sp, todayDate());
  const g = await gstContext();
  const { g9c } = await loadYear(fy);
  const wb = newWorkbook();
  addSheet(
    wb,
    "GSTR-9C",
    [{ header: "Item", width: 44 }, { header: "As per books", type: "money" }, { header: "As per GSTR-9", type: "money" }, { header: "Difference", type: "money" }],
    g9c.map((r) => [r.label, r.books, r.returns, r.diff]),
    { title: `GSTR-9C FY ${fy}${g.gstin ? `, GSTIN ${g.gstin}` : ""}` },
  );
  return workbookResponse(wb, `gstr9c-${fy}.xlsx`);
}
