import type { NextRequest } from "next/server";
import { connection } from "next/server";
import { addSheet, newWorkbook, workbookResponse } from "@/lib/excel";
import { fmtDate, parseISODate, todayDate, toISODate } from "@/lib/dates";
import { gstDownloadGuard } from "@/lib/gst-download";
import { booksReport } from "@/lib/books-report";

const REPORTS = ["trial-balance", "balance-sheet"];

export async function GET(req: NextRequest, ctx: RouteContext<"/export/books/[report]">) {
  await connection();
  // owners only, inside a business (the same rule as the GST downloads)
  const denied = await gstDownloadGuard();
  if (denied) return denied;
  const { report } = await ctx.params;
  if (!REPORTS.includes(report)) return new Response("Not found", { status: 404 });
  const asOf = parseISODate(req.nextUrl.searchParams.get("asOf")) ?? todayDate();
  const r = await booksReport(asOf);
  const wb = newWorkbook();
  if (report === "trial-balance") {
    const rows = r.tb.lines.map((l) => [l.section, l.name, l.amount > 0 ? l.amount : null, l.amount < 0 ? -l.amount : null]);
    if (r.tb.difference !== 0) rows.push(["", "Difference", r.tb.difference < 0 ? -r.tb.difference : null, r.tb.difference > 0 ? r.tb.difference : null]);
    addSheet(
      wb,
      "Trial balance",
      [
        { header: "Group", width: 28 },
        { header: "Ledger", width: 40 },
        { header: "Debit", type: "money", total: true },
        { header: "Credit", type: "money", total: true },
      ],
      rows,
      { title: `Trial balance as at ${fmtDate(asOf)}` },
    );
  } else {
    const side = (rows: typeof r.bs.assets) => rows.map((x) => [x.section, x.name, x.amount]);
    const cols = [
      { header: "Group", width: 28 },
      { header: "Ledger", width: 40 },
      { header: "Amount", type: "money" as const, total: true },
    ];
    addSheet(wb, "Liabilities", cols, side(r.bs.liabilities), { title: `Capital and liabilities as at ${fmtDate(asOf)}` });
    addSheet(wb, "Assets", cols, side(r.bs.assets), { title: `Assets as at ${fmtDate(asOf)}` });
  }
  return workbookResponse(wb, `${report}-${toISODate(asOf)}.xlsx`);
}
