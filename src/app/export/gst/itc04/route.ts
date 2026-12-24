import type { NextRequest } from "next/server";
import { connection } from "next/server";
import { addSheet, newWorkbook, workbookResponse, type Cell, type Col } from "@/lib/excel";
import { todayDate } from "@/lib/dates";
import { fyOf } from "@/lib/gst-math";
import { gstDownloadGuard } from "@/lib/gst-download";
import { selectedGstin } from "@/lib/branches-server";
import { loadJobWork } from "@/lib/job-work-server";
import { buildItc04, itc04Periods, outstanding } from "@/lib/job-work";

/** ITC-04 (job work) for a half-year or a year, as an Excel workbook: tables 4 and 5A and the goods still away. */
export async function GET(req: NextRequest) {
  await connection();
  const denied = await gstDownloadGuard();
  if (denied) return denied;
  const today = todayDate();
  const sp = req.nextUrl.searchParams;
  const fy = /^\d{4}-\d{2}$/.test(sp.get("fy") ?? "") ? sp.get("fy")! : fyOf(today);
  const periods = itc04Periods(fy);
  const h = periods.find((p) => p.key === sp.get("h")) ?? periods[2];
  const { sel, branch } = await selectedGstin();
  const { challans, receipts } = await loadJobWork(sel);
  const r = buildItc04(challans, receipts, h.from, h.to);
  const wb = newWorkbook();
  const sentCols: Col[] = [
    { header: "Challan no." },
    { header: "Challan date", type: "date" },
    { header: "Job worker" },
    { header: "Job worker GSTIN" },
    { header: "State" },
    { header: "Goods" },
    { header: "HSN" },
    { header: "UQC" },
    { header: "Quantity", type: "qty", total: true },
    { header: "Taxable value", type: "money", total: true },
    { header: "GST rate %", type: "qty" },
  ];
  addSheet(wb, "4 Sent", sentCols, r.sent.map((s): Cell[] => [s.challanNo, s.date, s.jobWorker, s.gstin, s.state, s.description, s.hsn, s.uqc, s.qty, s.taxable, s.rate]), {
    title: `ITC-04 table 4: goods sent to job workers, ${h.label}${branch ? ` (${branch.gstin})` : ""}`,
  });
  const recCols: Col[] = [
    { header: "Original challan no." },
    { header: "Original challan date", type: "date" },
    { header: "Job worker" },
    { header: "Job worker GSTIN" },
    { header: "Job worker's challan no." },
    { header: "Date received", type: "date" },
    { header: "Goods" },
    { header: "UQC" },
    { header: "Quantity", type: "qty", total: true },
  ];
  addSheet(wb, "5A Received", recCols, r.received.map((x): Cell[] => [x.challanNo, x.challanDate, x.jobWorker, x.gstin, x.refNo, x.date, x.description, x.uqc, x.qty]), {
    title: `ITC-04 table 5A: goods received back, ${h.label}`,
  });
  const away = outstanding(challans, receipts, h.to < today ? h.to : today);
  addSheet(
    wb,
    "With job workers",
    [{ header: "Challan no." }, { header: "Challan date", type: "date" }, { header: "Job worker" }, { header: "Goods" }, { header: "Pending", type: "qty", total: true }, { header: "Value", type: "money", total: true }, { header: "Days", type: "int" }, { header: "Over 1 year" }],
    away.map((o): Cell[] => [o.challanNo, o.date, o.jobWorker, o.itemName, o.pending, o.value, o.days, o.overdue ? "Yes" : ""]),
    { title: "Goods still with job workers" },
  );
  return workbookResponse(wb, `ITC-04_${fy}_${h.key}.xlsx`);
}
