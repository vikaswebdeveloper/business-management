import type { NextRequest } from "next/server";
import { connection } from "next/server";
import { addSheet, newWorkbook, workbookResponse, type Cell, type Col } from "@/lib/excel";
import { todayDate } from "@/lib/dates";
import { gstr9Lines } from "@/lib/gst-annual";
import { periodFromSearch, type HsnRow } from "@/lib/gst-math";
import { gstContext } from "@/lib/gst-reports";
import { loadYear } from "@/lib/gst-round2";
import { gstDownloadGuard } from "@/lib/gst-download";

const TAX: Col[] = [
  { header: "Taxable value", type: "money" },
  { header: "IGST", type: "money" },
  { header: "CGST", type: "money" },
  { header: "SGST", type: "money" },
  { header: "Cess", type: "money" },
];
const hsnCols: Col[] = [{ header: "HSN" }, { header: "Description", width: 26 }, { header: "UQC" }, { header: "Quantity", type: "qty" }, { header: "Rate %", type: "qty" }, ...TAX.map((c) => ({ ...c, total: true }))];
const hsnRows = (rows: HsnRow[]): Cell[][] => rows.map((h) => [h.hsn, h.desc, h.uqc, h.qty, h.rt, h.txval, h.iamt, h.camt, h.samt, h.csamt]);

/** GSTR-9 for the financial year in the address, as an Excel file. */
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
  const { g9 } = await loadYear(fy);
  const wb = newWorkbook();
  const title = `GSTR-9 FY ${fy}${g.gstin ? `, GSTIN ${g.gstin}` : ""}`;
  const rows: Cell[][] = gstr9Lines(g9).flatMap((part) => [[part.title, null, null, null, null, null, null], ...part.lines.map((l): Cell[] => [l.key, l.label, l.t.txval, l.t.iamt, l.t.camt, l.t.samt, l.t.csamt])]);
  rows.push(["9", "Tax payable", null, g9.t9.payable.i, g9.t9.payable.c, g9.t9.payable.s, g9.t9.payable.cs]);
  rows.push(["9", "Paid in cash", null, g9.t9.cash.i, g9.t9.cash.c, g9.t9.cash.s, g9.t9.cash.cs]);
  rows.push(["9", "Paid through ITC", null, g9.t9.itc.i, g9.t9.itc.c, g9.t9.itc.s, g9.t9.itc.cs]);
  rows.push(["9", "Interest", g9.t9.interest, null, null, null, null]);
  rows.push(["9", "Late fee", g9.t9.lateFee, null, null, null, null]);
  addSheet(wb, "GSTR-9", [{ header: "Row" }, { header: "Description", width: 70 }, ...TAX], rows, { title });
  addSheet(wb, "17 HSN outward", hsnCols, hsnRows(g9.hsnOut), { title: `${title}: HSN outward (17)` });
  addSheet(wb, "18 HSN inward", hsnCols, hsnRows(g9.hsnIn), { title: `${title}: HSN inward (18)` });
  return workbookResponse(wb, `gstr9-${fy}.xlsx`);
}
