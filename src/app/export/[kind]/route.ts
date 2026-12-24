import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser, isOwner } from "@/lib/auth";
import { addSheet, newWorkbook, workbookResponse, type Cell } from "@/lib/excel";
import {
  adjustmentWhere,
  expenseWhere,
  incomingWhere,
  ledgerFilters,
  outgoingWhere,
  paymentWhere,
  returnWhere,
  staffPaymentWhere,
} from "@/lib/filters";
import { rangeFromSearch } from "@/lib/request";
import { fmtDate, toISODate, todayDate } from "@/lib/dates";
import { getAgeing, getExpenseByCategory, getMonthly, getPartyBalances, getStatement, getStock, getSummary, num } from "@/lib/queries";
import { ADJUST_REASON_LABEL, CHEQUE_LABEL, STAFF_KINDS } from "@/lib/constants";
import type { SP } from "@/lib/paginate";
import { partyIdsAt } from "@/lib/location";
import { getStatementGoods } from "@/lib/statement-goods";
import { shortParticulars } from "@/lib/statement-particulars";
import { readLoc } from "@/lib/location-filter";

const STAFF_ALLOWED = ["incoming", "outgoing", "payments", "expenses", "stock", "returns", "adjustments", "prices"];
const KINDS = [...STAFF_ALLOWED, "staff-payments", "ledger", "statement", "profit-loss", "ageing"];

const ymd = (d: Date) => toISODate(d).replaceAll("-", "");
const itemsText = (lines: { item: { name: string; unit: string }; quantity: unknown }[]) =>
  lines.map((l) => `${l.item.name} ${num(l.quantity)} ${l.item.unit}`).join(", ");

export async function GET(req: NextRequest, ctx: RouteContext<"/export/[kind]">) {
  const user = await getCurrentUser();
  if (!user) return new Response("Please log in", { status: 401 });
  const { kind } = await ctx.params;
  if (!KINDS.includes(kind)) return new Response("Not found", { status: 404 });
  if (!user.business) return new Response("Choose a business first", { status: 403 });
  if (!isOwner(user) && !STAFF_ALLOWED.includes(kind)) return new Response("Not allowed", { status: 403 });

  const sp: SP = {};
  req.nextUrl.searchParams.forEach((v, k) => {
    sp[k] = v;
  });
  const today = todayDate();
  const range = rangeFromSearch(sp, today);
  const tag = `${ymd(range.from)}-${ymd(range.to)}`;
  const wb = newWorkbook();
  let filename = `${kind}-${tag}.xlsx`;

  switch (kind) {
    case "incoming": {
      const rows = await db.incoming.findMany({
        where: incomingWhere(sp, range),
        orderBy: [{ date: "asc" }, { id: "asc" }],
        include: { party: true, type: true, createdBy: true, lines: { include: { item: true } } },
      });
      addSheet(
        wb,
        "Purchases",
        [
          { header: "Date", type: "date" },
          { header: "Bill no." },
          { header: "Supplier", width: 26 },
          { header: "State" },
          { header: "Items", width: 40 },
          { header: "Type" },
          { header: "Amount", type: "money", total: true },
          { header: "Freight", type: "money", total: true },
          { header: "Entered by" },
          { header: "Note", width: 30 },
          { header: "Vehicle" },
          { header: "Driver" },
          { header: "From" },
          { header: "To" },
        ],
        rows.map((r): Cell[] => [r.date, r.billNo, r.party.name, r.party.state, itemsText(r.lines), r.type?.name, num(r.amount), num(r.freight), r.createdBy?.name, r.note, r.truckNo, r.driverName, r.fromPlace, r.toPlace]),
        { title: `Purchases ${fmtDate(range.from)} to ${fmtDate(range.to)}` },
      );
      addSheet(
        wb,
        "Item lines",
        [
          { header: "Date", type: "date" },
          { header: "Bill no." },
          { header: "Supplier", width: 26 },
          { header: "Item", width: 24 },
          { header: "Unit", width: 8 },
          { header: "Quantity", type: "qty", total: true },
          { header: "Rate", type: "money" },
          { header: "Amount", type: "money", total: true },
        ],
        rows.flatMap((r) => r.lines.map((l): Cell[] => [r.date, r.billNo, r.party.name, l.item.name, l.item.unit, num(l.quantity), num(l.rate), num(l.amount)])),
      );
      filename = `purchases-${tag}.xlsx`;
      break;
    }
    case "outgoing": {
      const rows = await db.outgoing.findMany({
        where: outgoingWhere(sp, range),
        orderBy: [{ date: "asc" }, { id: "asc" }],
        include: { party: true, type: true, createdBy: true, lines: { include: { item: true } } },
      });
      addSheet(
        wb,
        "Sales",
        [
          { header: "Date", type: "date" },
          { header: "Challan no." },
          { header: "Client", width: 26 },
          { header: "City" },
          { header: "Items", width: 40 },
          { header: "Type" },
          { header: "Status" },
          { header: "Amount", type: "money", total: true },
          { header: "Entered by" },
          { header: "Note", width: 30 },
          { header: "Vehicle" },
          { header: "Driver" },
          { header: "From" },
          { header: "To" },
        ],
        rows.map((r): Cell[] => [r.date, r.challanNo, r.party.name, r.party.city, itemsText(r.lines), r.type?.name, r.status === "PENDING" ? "Pending" : "Delivered", num(r.amount), r.createdBy?.name, r.note, r.truckNo, r.driverName, r.fromPlace, r.toPlace]),
        { title: `Sales ${fmtDate(range.from)} to ${fmtDate(range.to)}` },
      );
      addSheet(
        wb,
        "Item lines",
        [
          { header: "Date", type: "date" },
          { header: "Challan no." },
          { header: "Client", width: 26 },
          { header: "Item", width: 24 },
          { header: "Unit", width: 8 },
          { header: "Quantity", type: "qty", total: true },
          { header: "Rate", type: "money" },
          { header: "Amount", type: "money", total: true },
        ],
        rows.flatMap((r) => r.lines.map((l): Cell[] => [r.date, r.challanNo, r.party.name, l.item.name, l.item.unit, num(l.quantity), num(l.rate), num(l.amount)])),
      );
      filename = `deliveries-${tag}.xlsx`;
      break;
    }
    case "payments": {
      const rows = await db.payment.findMany({
        where: paymentWhere(sp, range),
        orderBy: [{ date: "asc" }, { id: "asc" }],
        include: { party: true, mode: true, term: true, createdBy: true },
      });
      addSheet(
        wb,
        "Payments",
        [
          { header: "Date", type: "date" },
          { header: "Party", width: 26 },
          { header: "Direction" },
          { header: "Mode" },
          { header: "Terms" },
          { header: "Reference" },
          { header: "Cheque no." },
          { header: "Bank" },
          { header: "Cheque status", width: 20 },
          { header: "Received", type: "money", total: true },
          { header: "Paid", type: "money", total: true },
          { header: "TDS", type: "money", total: true },
          { header: "TDS section" },
          { header: "Entered by" },
          { header: "Note", width: 30 },
        ],
        rows.map((r): Cell[] => {
          const bounced = r.chequeStatus === "BOUNCED";
          const status = r.chequeStatus ? (bounced ? "Bounced (not counted)" : CHEQUE_LABEL[r.chequeStatus]) : "";
          return [
            r.date,
            r.party.name,
            r.direction === "IN" ? "Received" : "Paid",
            r.mode?.name,
            r.term?.name,
            r.reference,
            r.chequeNo,
            r.bankName,
            status,
            r.direction === "IN" && !bounced ? num(r.amount) : null,
            r.direction === "OUT" && !bounced ? num(r.amount) : null,
            !bounced && num(r.tds) ? num(r.tds) : null,
            r.tdsSection,
            r.createdBy?.name,
            r.note,
          ];
        }),
        { title: `Payments ${fmtDate(range.from)} to ${fmtDate(range.to)}` },
      );
      break;
    }
    case "expenses": {
      const rows = await db.expense.findMany({
        where: expenseWhere(sp, range),
        orderBy: [{ date: "asc" }, { id: "asc" }],
        include: { category: true, mode: true, createdBy: true },
      });
      addSheet(
        wb,
        "Expenses",
        [
          { header: "Date", type: "date" },
          { header: "Category", width: 24 },
          { header: "Paid to", width: 22 },
          { header: "Mode" },
          { header: "Amount", type: "money", total: true },
          { header: "Entered by" },
          { header: "Note", width: 30 },
        ],
        rows.map((r): Cell[] => [r.date, r.category.name, r.paidTo, r.mode?.name, num(r.amount), r.createdBy?.name, r.note]),
        { title: `Expenses ${fmtDate(range.from)} to ${fmtDate(range.to)}` },
      );
      break;
    }
    case "staff-payments": {
      const rows = await db.staffPayment.findMany({
        where: staffPaymentWhere(sp, range),
        orderBy: [{ date: "asc" }, { id: "asc" }],
        include: { staff: true, mode: true },
      });
      const kinds = Object.fromEntries(STAFF_KINDS.map((k) => [k.value, k.label]));
      addSheet(
        wb,
        "Staff payments",
        [
          { header: "Date", type: "date" },
          { header: "Staff", width: 24 },
          { header: "Role" },
          { header: "Type" },
          { header: "Mode" },
          { header: "Amount", type: "money", total: true },
          { header: "Note", width: 30 },
        ],
        rows.map((r): Cell[] => [r.date, r.staff.name, r.staff.role, kinds[r.kind] ?? r.kind, r.mode?.name, num(r.amount), r.note]),
        { title: `Staff payments ${fmtDate(range.from)} to ${fmtDate(range.to)}` },
      );
      break;
    }
    case "prices": {
      const items = await db.item.findMany({ where: { active: true }, orderBy: { name: "asc" } });
      addSheet(
        wb,
        "Price list",
        [
          { header: "Product", width: 28 },
          { header: "Unit", width: 8 },
          { header: "Selling price", type: "money" },
          { header: "Purchase price", type: "money" },
          { header: "Margin", type: "money" },
        ],
        items.map((i): Cell[] => [i.name, i.unit, num(i.defaultRate), num(i.purchaseRate), num(i.defaultRate) - num(i.purchaseRate)]),
        { title: `Price list as on ${fmtDate(today)}` },
      );
      filename = `price-list-${ymd(today)}.xlsx`;
      break;
    }
    case "stock": {
      const rows = await getStock();
      addSheet(
        wb,
        "Stock",
        [
          { header: "Item", width: 26 },
          { header: "Unit", width: 8 },
          { header: "Total in", type: "qty" },
          { header: "Total out", type: "qty" },
          { header: "In stock", type: "qty" },
          { header: "Avg. rate", type: "money" },
          { header: "Value", type: "money", total: true },
          { header: "Low-stock level", type: "qty" },
          { header: "Status" },
        ],
        rows.map((r): Cell[] => [r.name, r.unit, r.totalIn, r.totalOut, r.balance, r.avgRate, r.value, r.lowStockLevel, r.balance < 0 ? "Negative" : r.isLow ? "Low" : "OK"]),
        { title: `Stock as on ${fmtDate(today)}` },
      );
      filename = `stock-${ymd(today)}.xlsx`;
      break;
    }
    case "ledger": {
      const f = ledgerFilters(sp);
      const [all, atLoc] = await Promise.all([getPartyBalances(f.type), partyIdsAt(f.loc)]);
      const rows = atLoc ? all.filter((r) => atLoc.has(r.id)) : all;
      addSheet(
        wb,
        f.type === "CLIENT" ? "Clients" : "Suppliers",
        [
          { header: "Name", width: 28 },
          { header: "Phone" },
          { header: "City" },
          { header: "Opening", type: "money", total: true },
          { header: f.type === "CLIENT" ? "Billed" : "Purchased", type: "money", total: true },
          { header: f.type === "CLIENT" ? "Received" : "Paid", type: "money", total: true },
          { header: "Balance", type: "money", total: true },
        ],
        rows.map((r): Cell[] => [r.name, r.phone, r.city, r.opening, r.billed, r.paid, r.balance]),
        { title: `${f.type === "CLIENT" ? "Client" : "Supplier"} ledger as on ${fmtDate(today)}` },
      );
      filename = `ledger-${f.type.toLowerCase()}s-${ymd(today)}.xlsx`;
      break;
    }
    case "statement": {
      const id = Number.parseInt(String(sp.id ?? ""), 10);
      const [st, clientGoods, supplierGoods] = Number.isFinite(id)
        ? await Promise.all([getStatement(id), getStatementGoods(id, true), getStatementGoods(id, false)])
        : [null, null, null];
      if (!st) return new Response("Not found", { status: 404 });
      // bills show their number and HSN codes, as on the statement page
      const goods = (st.isClient ? clientGoods : supplierGoods) ?? new Map();
      const typeLabel = { OPENING: "Opening", BILL: "Bill", PAYMENT: "Payment", BOUNCED: "Bounced", RETURN: "Return" } as const;
      addSheet(
        wb,
        "Statement",
        [
          { header: "Date", type: "date" },
          { header: "Type" },
          { header: "Ref" },
          { header: "Particulars (HSN)", width: 50 },
          { header: "Debit", type: "money", total: true },
          { header: "Credit", type: "money", total: true },
          { header: "Balance", type: "money" },
        ],
        [
          [null, "Opening", "", "Opening balance", null, null, st.opening] as Cell[],
          ...st.entries.map((e): Cell[] => [e.date, typeLabel[e.kind], e.ref, shortParticulars(e, goods), e.debit || null, e.credit || null, e.balance]),
        ],
        { title: `Statement - ${st.party.name}` },
      );
      filename = `statement-${st.party.name.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-${ymd(today)}.xlsx`;
      break;
    }
    case "profit-loss": {
      const [summary, monthly, cats] = await Promise.all([getSummary(range), getMonthly(range), getExpenseByCategory(range, false)]);
      addSheet(
        wb,
        "Monthly",
        [
          { header: "Month" },
          { header: "Sales", type: "money", total: true },
          { header: "Cost of goods sold", type: "money", total: true },
          { header: "Other costs", type: "money", total: true },
          { header: "Net profit", type: "money", total: true },
          { header: "Purchases (for information)", type: "money", total: true },
        ],
        monthly.map((m): Cell[] => [m.month, m.sales, m.cogs, m.expenses, m.profit, m.purchases]),
        { title: `Profit & Loss ${fmtDate(range.from)} to ${fmtDate(range.to)}` },
      );
      addSheet(
        wb,
        "Summary",
        [{ header: "Item", width: 34 }, { header: "Amount", type: "money" }],
        [
          ["Trading account", null],
          ["Sales", summary.grossSales],
          ["Less: returns from clients", summary.salesReturns],
          ["Net sales", summary.sales],
          ["Opening stock", summary.openingStock],
          ["Add: purchases at cost, less returns to suppliers", summary.purchaseCost],
          ["Less: closing stock", summary.closingStock],
          ["Less: stock damaged or missing, net (shown below)", summary.stockLoss],
          ["Cost of goods sold", summary.cogs],
          ["Freight on purchases", summary.freight],
          ...(summary.books.directIncome ? [["Add: direct income (Books)", summary.books.directIncome] as Cell[]] : []),
          ...(summary.books.directExpense ? [["Less: direct expenses (Books)", summary.books.directExpense] as Cell[]] : []),
          ["Gross profit", summary.grossProfit],
          ["Profit and loss account", null],
          ["Less: damaged or missing stock (net)", summary.stockLoss],
          ...cats.map((c): Cell[] => [`Less: ${c.name}`, c.value]),
          ["Less: staff salaries, wages and bonus", summary.staff],
          ["Add: round-off on bills (net)", summary.roundOff],
          ...(summary.books.indirectIncome ? [["Add: other income (Books)", summary.books.indirectIncome] as Cell[]] : []),
          ...(summary.books.indirectExpense ? [["Less: other expenses (Books)", summary.books.indirectExpense] as Cell[]] : []),
          ...(summary.books.depreciation ? [["Less: depreciation on fixed assets", summary.books.depreciation] as Cell[]] : []),
          ["Net profit", summary.netProfit],
          ["Staff advances given (receivable, not an expense)", summary.staffAdvances],
        ],
      );
      break;
    }
    case "returns": {
      const rows = await db.returnDoc.findMany({
        where: returnWhere(sp, range),
        orderBy: [{ date: "asc" }, { id: "asc" }],
        include: { party: true, lines: { include: { item: true } } },
      });
      addSheet(
        wb,
        "Returns",
        [
          { header: "Date", type: "date" },
          { header: "Direction" },
          { header: "Party", width: 26 },
          { header: "Items", width: 40 },
          { header: "Against" },
          { header: "Reason", width: 24 },
          { header: "Amount", type: "money", total: true },
        ],
        rows.map((r): Cell[] => [r.date, r.direction === "FROM_CLIENT" ? "From client" : "To supplier", r.party.name, itemsText(r.lines), r.reference, r.reason, num(r.amount)]),
        { title: `Returns ${fmtDate(range.from)} to ${fmtDate(range.to)}` },
      );
      break;
    }
    case "adjustments": {
      const rows = await db.stockAdjustment.findMany({
        where: adjustmentWhere(sp, range),
        orderBy: [{ date: "asc" }, { id: "asc" }],
        include: { item: true, createdBy: true },
      });
      addSheet(
        wb,
        "Adjustments",
        [
          { header: "Date", type: "date" },
          { header: "Item", width: 24 },
          { header: "Unit", width: 8 },
          { header: "Quantity (+/-)", type: "qty" },
          { header: "Reason" },
          { header: "Entered by" },
          { header: "Note", width: 30 },
        ],
        rows.map((r): Cell[] => [r.date, r.item.name, r.item.unit, num(r.quantity), ADJUST_REASON_LABEL[r.reason] ?? r.reason, r.createdBy?.name, r.note]),
        { title: `Stock adjustments ${fmtDate(range.from)} to ${fmtDate(range.to)}` },
      );
      break;
    }
    case "ageing": {
      const type = sp.type === "supplier" ? "SUPPLIER" : "CLIENT";
      const [a, atLoc] = await Promise.all([getAgeing(type, today), partyIdsAt(readLoc(sp.loc))]);
      if (atLoc) a.rows = a.rows.filter((r) => atLoc.has(r.id));
      addSheet(
        wb,
        "Ageing",
        [
          { header: "Name", width: 28 },
          { header: "Phone" },
          { header: "Credit days", type: "int" },
          { header: "Not due", type: "money", total: true },
          { header: "1-30", type: "money", total: true },
          { header: "31-60", type: "money", total: true },
          { header: "61-90", type: "money", total: true },
          { header: "90+", type: "money", total: true },
          { header: "Total", type: "money", total: true },
          { header: "Oldest overdue (days)", type: "int", width: 22 },
        ],
        a.rows.map((r): Cell[] => [r.name, r.phone, r.creditDays, r.notDue, r.d1_30, r.d31_60, r.d61_90, r.d90plus, r.total, r.oldestOverdueDays]),
        { title: `${type === "CLIENT" ? "Receivable" : "Payable"} ageing as on ${fmtDate(today)}` },
      );
      filename = `ageing-${type.toLowerCase()}s-${ymd(today)}.xlsx`;
      break;
    }
  }

  return workbookResponse(wb, filename);
}
