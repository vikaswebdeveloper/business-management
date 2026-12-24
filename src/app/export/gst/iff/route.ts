import type { NextRequest } from "next/server";
import { connection } from "next/server";
import { addSheet, newWorkbook, workbookResponse, type Cell, type Col } from "@/lib/excel";
import { todayDate } from "@/lib/dates";
import { buildGstr1, periodFromSearch, type GstDoc } from "@/lib/gst-math";
import { iffJson, isIffMonth } from "@/lib/gst-amend";
import { gstContext, loadGst } from "@/lib/gst-reports";
import { amendmentsFor } from "@/lib/gst-round2";
import { gstDownloadGuard, jsonDownload } from "@/lib/gst-download";

const COLS: Col[] = [
  { header: "GSTIN of recipient", width: 18 },
  { header: "Party", width: 26 },
  { header: "No.", width: 16 },
  { header: "Date", type: "date" },
  { header: "Value", type: "money" },
  { header: "Place of supply" },
  { header: "Taxable value", type: "money", total: true },
  { header: "IGST", type: "money", total: true },
  { header: "CGST", type: "money", total: true },
  { header: "SGST", type: "money", total: true },
  { header: "Cess", type: "money", total: true },
];
const rows = (docs: GstDoc[]): Cell[][] => docs.map((d) => [d.gstin, d.partyName, d.no, d.date, d.total, d.pos, d.txval, d.iamt, d.camt, d.samt, d.csamt]);

/** IFF for a month: Excel, or the JSON for the GST portal (?format=json). */
export async function GET(req: NextRequest) {
  await connection();
  const denied = await gstDownloadGuard();
  if (denied) return denied;
  const sp: Record<string, string> = {};
  req.nextUrl.searchParams.forEach((v, k) => {
    sp[k] = v;
  });
  const period = periodFromSearch(sp, todayDate());
  if (period.kind !== "month" || !isIffMonth(period.index)) return new Response("IFF is only for the first two months of a quarter", { status: 400 });
  const g = await gstContext();
  const [data, am] = await Promise.all([loadGst(period), amendmentsFor(period)]);
  const r = buildGstr1(data.sales, data.creditNotes, g.sellerState);
  if (sp.format === "json") return jsonDownload(iffJson(r, g.gstin, period.fp, am), `IFF-${g.gstin || "business"}-${period.fp}.json`);
  const wb = newWorkbook();
  const title = `IFF ${period.label}${g.gstin ? `, GSTIN ${g.gstin}` : ""}`;
  addSheet(wb, "b2b", COLS, rows(r.b2b), { title: `${title}: B2B invoices` });
  addSheet(wb, "cdnr", COLS, rows(r.cdnr), { title: `${title}: credit notes, registered` });
  return workbookResponse(wb, `iff-${period.fp}.xlsx`);
}
