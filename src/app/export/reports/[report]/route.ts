import type { NextRequest } from "next/server";
import { getCurrentUser, isOwner } from "@/lib/auth";
import { addSheet, newWorkbook, workbookResponse, type Cell } from "@/lib/excel";
import { rangeFromSearch } from "@/lib/request";
import { fmtDate, toISODate, todayDate } from "@/lib/dates";
import { getAgeing } from "@/lib/queries";
import { isReportKey, reportOf, type RateRow } from "@/lib/reports";
import { loadDayBook, loadRateWise, loadRegister, loadStockSummary } from "@/lib/reports-server";
import type { SP } from "@/lib/paginate";

const ymd = (d: Date) => toISODate(d).replaceAll("-", "");

/** Excel download of a report (src/app/(app)/reports), with the dates and choices of the page. Owners only. */
export async function GET(req: NextRequest, ctx: RouteContext<"/export/reports/[report]">) {
  const user = await getCurrentUser();
  if (!user) return new Response("Please log in", { status: 401 });
  if (!user.business) return new Response("Choose a business first", { status: 403 });
  if (!isOwner(user)) return new Response("Not allowed", { status: 403 });
  const { report } = await ctx.params;
  if (!isReportKey(report)) return new Response("Not found", { status: 404 });

  const sp: SP = {};
  req.nextUrl.searchParams.forEach((v, k) => {
    sp[k] = v;
  });
  const range = rangeFromSearch(sp, todayDate());
  const period = `${fmtDate(range.from)} to ${fmtDate(range.to)}`;
  const title = reportOf(report).title;
  const wb = newWorkbook();
  let filename = `${report}-${ymd(range.from)}-${ymd(range.to)}.xlsx`;

  switch (report) {
    case "day-book": {
      const book = await loadDayBook(range);
      const type = typeof sp.type === "string" ? sp.type : null;
      addSheet(
        wb,
        "Day book",
        [{ header: "Date", type: "date" }, { header: "Voucher" }, { header: "No." }, { header: "Party or account", width: 30 }, { header: "Details", width: 36 }, { header: "Amount", type: "money", total: true }],
        book.rows.filter((v) => !type || v.type === type).map((v): Cell[] => [v.date, v.type, v.no, v.party, v.details, v.amount]),
        { title: `${title} ${period}` },
      );
      break;
    }
    case "stock-summary": {
      const rows = await loadStockSummary(range);
      addSheet(
        wb,
        "Stock summary",
        [
          { header: "Item", width: 28 },
          { header: "Unit" },
          { header: "Opening qty", type: "qty" },
          { header: "Opening value", type: "money", total: true },
          { header: "Inward qty", type: "qty" },
          { header: "Inward value", type: "money", total: true },
          { header: "Outward qty", type: "qty" },
          { header: "Outward value", type: "money", total: true },
          { header: "Closing qty", type: "qty" },
          { header: "Closing value", type: "money", total: true },
        ],
        rows.map((r): Cell[] => [r.name, r.unit, r.openingQty, r.openingValue, r.inQty, r.inValue, r.outQty, r.outValue, r.closingQty, r.closingValue]),
        { title: `${title} ${period}` },
      );
      break;
    }
    case "outstanding": {
      const today = todayDate();
      const sheets = [
        { name: "Receivable", type: "CLIENT" as const, who: "Client" },
        { name: "Payable", type: "SUPPLIER" as const, who: "Supplier" },
      ];
      for (const s of sheets) {
        const ageing = await getAgeing(s.type, today);
        addSheet(
          wb,
          s.name,
          [
            { header: s.who, width: 28 },
            { header: "Phone" },
            { header: "Oldest unpaid bill", type: "date" },
            { header: "Not due", type: "money", total: true },
            { header: "1-30 days", type: "money", total: true },
            { header: "31-60 days", type: "money", total: true },
            { header: "61-90 days", type: "money", total: true },
            { header: "90+ days", type: "money", total: true },
            { header: "Total due", type: "money", total: true },
          ],
          ageing.rows.filter((r) => r.total > 0.5).map((r): Cell[] => [r.name, r.phone, r.oldestUnpaid ?? null, r.notDue, r.d1_30, r.d31_60, r.d61_90, r.d90plus, r.total]),
          { title: `Outstanding ${s.name.toLowerCase()} as on ${fmtDate(today)}` },
        );
      }
      filename = `outstanding-${ymd(today)}.xlsx`;
      break;
    }
    case "sales-register":
    case "purchase-register": {
      const sales = report === "sales-register";
      for (const by of ["item", "party"] as const) {
        const rows = await loadRegister(range, sales, by);
        const who = by === "item" ? "Item" : sales ? "Client" : "Supplier";
        addSheet(
          wb,
          `${who}-wise`,
          [
            { header: who, width: 30 },
            ...(by === "item" ? [{ header: "Quantity", type: "qty" as const }, { header: "Unit" }] : []),
            { header: "Taxable value", type: "money", total: true },
            { header: "GST", type: "money", total: true },
            { header: "Total", type: "money", total: true },
          ],
          rows.map((r): Cell[] => [r.name, ...(by === "item" ? [r.qty, r.unit] : []), r.taxable, r.tax, r.total]),
          { title: `${title} ${period}, ${sales ? "credit" : "debit"} notes taken off` },
        );
      }
      break;
    }
    case "gst-rates": {
      const { sales, purchases } = await loadRateWise(range);
      const cols = [
        { header: "Rate", width: 16 },
        { header: "Taxable value", type: "money" as const, total: true },
        { header: "IGST", type: "money" as const, total: true },
        { header: "CGST", type: "money" as const, total: true },
        { header: "SGST / UTGST", type: "money" as const, total: true },
        { header: "Cess", type: "money" as const, total: true },
        { header: "Total tax", type: "money" as const, total: true },
        { header: "Total", type: "money" as const, total: true },
      ];
      const toRows = (rows: RateRow[]) => rows.map((r): Cell[] => [r.label, r.txval, r.iamt, r.camt, r.samt, r.csamt, r.tax, r.total]);
      addSheet(wb, "Sales", cols, toRows(sales), { title: `GST rate-wise sales less credit notes ${period}` });
      addSheet(wb, "Purchases", cols, toRows(purchases), { title: `GST rate-wise purchases and expenses less debit notes ${period}` });
      break;
    }
  }
  return workbookResponse(wb, filename);
}
