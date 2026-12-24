import { db } from "@/lib/db";
import { getCurrentUser, isOwner } from "@/lib/auth";
import { addSheet, newWorkbook, workbookResponse, type Cell, type Col } from "@/lib/excel";
import { getBusiness, num } from "@/lib/queries";
import { toISODate, todayDate } from "@/lib/dates";
import { withCancelled } from "@/lib/tenant";
import { ADJUST_REASON_LABEL, STAFF_KINDS } from "@/lib/constants";
import { stateName } from "@/lib/gst";

// "Download all my data": every record of the current business in one Excel file, a sheet per kind of record. Owner
// only. Never contains logins, passwords or another business's data (every query goes through the business-scoped db).

/** Rows per sheet. Far above what a small business has; a sheet that hits it says so on the first sheet. */
const LIMIT = 100_000;

const yes = (b: boolean | null | undefined) => (b ? "Yes" : "No");
const n = (v: unknown) => (v === null || v === undefined ? null : num(v));

// sales and purchases include cancelled invoices and job work challans: the where names the fields, so the default
// filters of src/lib/tenant.ts stay out of the way
const ALL_SALES = { AND: [withCancelled({}), { OR: [{ jobWork: true }, { jobWork: false }] }] };
const ALL_PURCHASES = { OR: [{ jobWorkOutgoingId: null }, { jobWorkOutgoingId: { not: null } }] };

const TAX_COLS: Col[] = [
  { header: "Taxable value", type: "money", total: true },
  { header: "CGST", type: "money", total: true },
  { header: "SGST / UTGST", type: "money", total: true },
  { header: "IGST", type: "money", total: true },
  { header: "Cess", type: "money", total: true },
];
const LINE_COLS: Col[] = [
  { header: "Item", width: 28 },
  { header: "HSN" },
  { header: "Quantity", type: "qty" },
  { header: "Unit" },
  { header: "Rate", type: "money" },
  { header: "Discount %", type: "qty" },
  ...TAX_COLS,
  { header: "GST %", type: "qty" },
];
type TaxRow = { amount: unknown; cgst: unknown; sgst: unknown; igst: unknown; cess: unknown };
type LineRow = TaxRow & { item: { name: string; unit: string }; hsn: string | null; quantity: unknown; rate: unknown; discountPct: unknown; gstRate: unknown };
const lineCells = (l: LineRow): Cell[] => [l.item.name, l.hsn, n(l.quantity), l.item.unit, n(l.rate), n(l.discountPct), n(l.amount), n(l.cgst), n(l.sgst), n(l.igst), n(l.cess), n(l.gstRate)];
const taxCells = (r: { taxable: unknown; cgst: unknown; sgst: unknown; igst: unknown; cess: unknown }): Cell[] => [n(r.taxable), n(r.cgst), n(r.sgst), n(r.igst), n(r.cess)];

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return new Response("Please log in", { status: 401 });
  if (!user.business) return new Response("Choose a business first", { status: 403 });
  if (!isOwner(user)) return new Response("Not allowed", { status: 403 });

  const take = LIMIT;
  const [business, options, items, parties, sales, purchases, returns, payments, expenses, staff, staffPays, adjustments, accounts, journals, orders] = await Promise.all([
    getBusiness(),
    db.option.findMany({ orderBy: [{ kind: "asc" }, { sortOrder: "asc" }], take }),
    db.item.findMany({ orderBy: { name: "asc" }, take }),
    db.party.findMany({ orderBy: [{ type: "asc" }, { name: "asc" }], take }),
    db.outgoing.findMany({ where: ALL_SALES, orderBy: [{ date: "asc" }, { id: "asc" }], take, include: { party: true, type: true, lines: { include: { item: true }, orderBy: { id: "asc" } } } }),
    db.incoming.findMany({ where: ALL_PURCHASES, orderBy: [{ date: "asc" }, { id: "asc" }], take, include: { party: true, type: true, lines: { include: { item: true }, orderBy: { id: "asc" } } } }),
    db.returnDoc.findMany({ orderBy: [{ date: "asc" }, { id: "asc" }], take, include: { party: true, lines: { include: { item: true }, orderBy: { id: "asc" } } } }),
    db.payment.findMany({ orderBy: [{ date: "asc" }, { id: "asc" }], take, include: { party: true, mode: true, term: true } }),
    db.expense.findMany({ orderBy: [{ date: "asc" }, { id: "asc" }], take, include: { category: true, mode: true } }),
    db.staff.findMany({ orderBy: { name: "asc" }, take }),
    db.staffPayment.findMany({ orderBy: [{ date: "asc" }, { id: "asc" }], take, include: { staff: true, mode: true } }),
    db.stockAdjustment.findMany({ orderBy: [{ date: "asc" }, { id: "asc" }], take, include: { item: true } }),
    db.ledgerAccount.findMany({ orderBy: { name: "asc" }, take }),
    db.journal.findMany({ orderBy: [{ date: "asc" }, { id: "asc" }], take, include: { debitAccount: true, creditAccount: true } }),
    db.order.findMany({ orderBy: [{ date: "asc" }, { id: "asc" }], take, include: { party: true, lines: { include: { item: true }, orderBy: { id: "asc" } } } }),
  ]);
  const staffKind = new Map<string, string>(STAFF_KINDS.map((k) => [k.value, k.label]));

  const wb = newWorkbook();
  const sheets: [string, number][] = [];
  const sheet = (name: string, cols: Col[], rows: Cell[][]) => {
    addSheet(wb, name, cols, rows);
    sheets.push([name, rows.length]);
  };
  // the first sheet says what is in the file; it is filled in once every other sheet is added
  const readMe = wb.addWorksheet("Read me");

  sheet(
    "Items",
    [
      { header: "Name", width: 28 },
      { header: "Unit" },
      { header: "HSN code" },
      { header: "HSN description", width: 28 },
      { header: "GST rate %", type: "qty" },
      { header: "Cess %", type: "qty" },
      { header: "Cess per unit", type: "money" },
      { header: "Taxability" },
      { header: "Selling price", type: "money" },
      { header: "Purchase price", type: "money" },
      { header: "Price includes GST" },
      { header: "Is service" },
      { header: "Opening quantity", type: "qty" },
      { header: "Opening value", type: "money" },
      { header: "Low stock level", type: "qty" },
      { header: "Active" },
    ],
    items.map((i): Cell[] => [i.name, i.unit, i.hsn, i.hsnDescription, n(i.gstRate), n(i.cessRate), n(i.cessPerUnit), i.taxability, n(i.defaultRate), n(i.purchaseRate), yes(i.rateIncludesTax), yes(i.isService), n(i.openingQty), n(i.openingValue), n(i.lowStockLevel), yes(i.active)]),
  );
  sheet(
    "Clients and suppliers",
    [
      { header: "Type" },
      { header: "Name", width: 28 },
      { header: "Phone" },
      { header: "GSTIN", width: 18 },
      { header: "GST type" },
      { header: "State" },
      { header: "City" },
      { header: "Address", width: 30 },
      { header: "PIN code" },
      { header: "Opening balance", type: "money" },
      { header: "Credit days", type: "int" },
      { header: "Active" },
    ],
    parties.map((p): Cell[] => [p.type === "CLIENT" ? "Client" : "Supplier", p.name, p.phone, p.gstin, p.gstType, p.state ?? stateName(p.stateCode), p.city, p.address, p.pincode, n(p.openingBalance), p.creditDays, yes(p.active)]),
  );
  sheet(
    "Sales",
    [
      { header: "Entry id", type: "int" },
      { header: "Date", type: "date" },
      { header: "Invoice no." },
      { header: "Challan no." },
      { header: "Client", width: 26 },
      { header: "Client GSTIN", width: 18 },
      { header: "Place of supply" },
      { header: "Type" },
      { header: "Status" },
      ...TAX_COLS,
      { header: "Round-off", type: "money", total: true },
      { header: "Total", type: "money", total: true },
      { header: "TCS", type: "money", total: true },
      { header: "Reverse charge" },
      { header: "Export / SEZ under LUT" },
      { header: "Cancelled" },
      { header: "Cancel reason" },
      { header: "Job work challan" },
      { header: "IRN", width: 30 },
      { header: "E-way bill no." },
      { header: "Note", width: 30 },
    ],
    sales.map((s): Cell[] => [s.id, s.date, s.invoiceNo, s.challanNo, s.party.name, s.party.gstin, stateName(s.placeOfSupply), s.type?.name, s.status, ...taxCells(s), n(s.roundOff), n(s.amount), n(s.tcs), yes(s.reverseCharge), yes(s.lut), yes(s.cancelled), s.cancelReason, yes(s.jobWork), s.irn, s.ewayBillNo, s.note]),
  );
  sheet(
    "Sale lines",
    [{ header: "Entry id", type: "int" }, { header: "Date", type: "date" }, { header: "Invoice no." }, ...LINE_COLS],
    sales.flatMap((s) => s.lines.map((l): Cell[] => [s.id, s.date, s.invoiceNo ?? s.challanNo, ...lineCells(l)])),
  );
  sheet(
    "Purchases",
    [
      { header: "Entry id", type: "int" },
      { header: "Date", type: "date" },
      { header: "Bill no." },
      { header: "Supplier", width: 26 },
      { header: "Supplier GSTIN", width: 18 },
      { header: "Place of supply" },
      { header: "Type" },
      ...TAX_COLS,
      { header: "Round-off", type: "money", total: true },
      { header: "Total", type: "money", total: true },
      { header: "Freight", type: "money", total: true },
      { header: "TDS", type: "money", total: true },
      { header: "Reverse charge" },
      { header: "Tax credit (ITC) allowed" },
      { header: "ITC reversed", type: "money", total: true },
      { header: "Bill of entry no." },
      { header: "Bill of entry date", type: "date" },
      { header: "From job worker" },
      { header: "Note", width: 30 },
    ],
    purchases.map((p): Cell[] => [p.id, p.date, p.billNo, p.party.name, p.party.gstin, stateName(p.placeOfSupply), p.type?.name, ...taxCells(p), n(p.roundOff), n(p.amount), n(p.freight), n(p.tds), yes(p.reverseCharge), yes(p.itcEligible), n(p.itcReversed), p.billOfEntryNo, p.billOfEntryDate, yes(p.jobWorkOutgoingId !== null), p.note]),
  );
  sheet(
    "Purchase lines",
    [{ header: "Entry id", type: "int" }, { header: "Date", type: "date" }, { header: "Bill no." }, ...LINE_COLS],
    purchases.flatMap((p) => p.lines.map((l): Cell[] => [p.id, p.date, p.billNo, ...lineCells(l)])),
  );
  sheet(
    "Returns",
    [
      { header: "Entry id", type: "int" },
      { header: "Date", type: "date" },
      { header: "Kind", width: 20 },
      { header: "Note no." },
      { header: "Party", width: 26 },
      { header: "Reference" },
      { header: "Reason", width: 24 },
      ...TAX_COLS,
      { header: "Round-off", type: "money", total: true },
      { header: "Total", type: "money", total: true },
      { header: "Note", width: 30 },
    ],
    returns.map((r): Cell[] => [r.id, r.date, r.direction === "IN" ? "Return from client" : "Return to supplier", r.noteNo, r.party.name, r.reference, r.reason, ...taxCells(r), n(r.roundOff), n(r.amount), r.note]),
  );
  sheet(
    "Return lines",
    [{ header: "Entry id", type: "int" }, { header: "Date", type: "date" }, { header: "Note no." }, ...LINE_COLS],
    returns.flatMap((r) => r.lines.map((l): Cell[] => [r.id, r.date, r.noteNo, ...lineCells(l)])),
  );
  sheet(
    "Payments",
    [
      { header: "Date", type: "date" },
      { header: "Direction" },
      { header: "Party", width: 26 },
      { header: "Amount", type: "money", total: true },
      { header: "TDS", type: "money", total: true },
      { header: "TDS section" },
      { header: "Mode" },
      { header: "Terms" },
      { header: "Reference" },
      { header: "Cheque no." },
      { header: "Cheque date", type: "date" },
      { header: "Bank" },
      { header: "Cheque status" },
      { header: "Advance with GST" },
      { header: "Note", width: 30 },
    ],
    payments.map((p): Cell[] => [p.date, p.direction === "IN" ? "Received" : "Paid", p.party.name, n(p.amount), n(p.tds), p.tdsSection, p.mode?.name, p.term?.name, p.reference, p.chequeNo, p.chequeDate, p.bankName, p.chequeStatus || null, yes(p.advance), p.note]),
  );
  sheet(
    "Expenses",
    [
      { header: "Date", type: "date" },
      { header: "Category" },
      { header: "Amount", type: "money", total: true },
      { header: "Taxable value", type: "money", total: true },
      { header: "CGST", type: "money", total: true },
      { header: "SGST / UTGST", type: "money", total: true },
      { header: "IGST", type: "money", total: true },
      { header: "Supplier GSTIN", width: 18 },
      { header: "Tax credit (ITC) allowed" },
      { header: "Paid to" },
      { header: "Mode" },
      { header: "Note", width: 30 },
    ],
    expenses.map((e): Cell[] => [e.date, e.category.name, n(e.amount), n(e.taxable), n(e.cgst), n(e.sgst), n(e.igst), e.supplierGstin, yes(e.itcEligible), e.paidTo, e.mode?.name, e.note]),
  );
  sheet(
    "Staff",
    [{ header: "Name", width: 24 }, { header: "Phone" }, { header: "Role" }, { header: "Wage type" }, { header: "Wage", type: "money" }, { header: "Joined", type: "date" }, { header: "Active" }],
    staff.map((s): Cell[] => [s.name, s.phone, s.role, s.wageType, n(s.wageAmount), s.joinDate, yes(s.active)]),
  );
  sheet(
    "Staff payments",
    [{ header: "Date", type: "date" }, { header: "Staff member", width: 24 }, { header: "Kind" }, { header: "Amount", type: "money", total: true }, { header: "Mode" }, { header: "Note", width: 30 }],
    staffPays.map((p): Cell[] => [p.date, p.staff.name, staffKind.get(p.kind) ?? p.kind, n(p.amount), p.mode?.name, p.note]),
  );
  sheet(
    "Stock adjustments",
    [{ header: "Date", type: "date" }, { header: "Item", width: 28 }, { header: "Quantity", type: "qty" }, { header: "Unit" }, { header: "Reason" }, { header: "Note", width: 30 }],
    adjustments.map((a): Cell[] => [a.date, a.item.name, n(a.quantity), a.item.unit, ADJUST_REASON_LABEL[a.reason] ?? a.reason, a.note]),
  );
  sheet(
    "Ledger accounts",
    [{ header: "Name", width: 28 }, { header: "Group" }, { header: "Opening balance (Dr +, Cr -)", type: "money" }, { header: "Depreciation %", type: "qty" }, { header: "Active" }],
    accounts.map((a): Cell[] => [a.name, a.group, n(a.openingBalance), n(a.depreciationRate), yes(a.active)]),
  );
  sheet(
    "Journal vouchers",
    [{ header: "Date", type: "date" }, { header: "Debit account", width: 26 }, { header: "Credit account", width: 26 }, { header: "Amount", type: "money", total: true }, { header: "Note", width: 30 }],
    journals.map((j): Cell[] => [j.date, j.debitAccount.name, j.creditAccount.name, n(j.amount), j.note]),
  );
  sheet(
    "Quotations and orders",
    [
      { header: "Entry id", type: "int" },
      { header: "Kind" },
      { header: "Number" },
      { header: "Date", type: "date" },
      { header: "Valid until", type: "date" },
      { header: "Party", width: 26 },
      { header: "Status" },
      ...TAX_COLS,
      { header: "Round-off", type: "money" },
      { header: "Total", type: "money", total: true },
      { header: "Terms", width: 30 },
      { header: "Note", width: 30 },
    ],
    orders.map((o): Cell[] => [o.id, o.kind === "QUOTE" ? "Quotation" : "Purchase order", o.orderNo, o.date, o.validUntil, o.party.name, o.status, ...taxCells(o), n(o.roundOff), n(o.amount), o.terms, o.note]),
  );
  sheet(
    "Quotation and order lines",
    [{ header: "Entry id", type: "int" }, { header: "Number" }, ...LINE_COLS],
    orders.flatMap((o) => o.lines.map((l): Cell[] => [o.id, o.orderNo, ...lineCells(l)])),
  );
  sheet(
    "Lists",
    [{ header: "List" }, { header: "Value", width: 26 }, { header: "Active" }],
    options.map((o): Cell[] => [o.kind, o.name, yes(o.active)]),
  );

  // Read me: what this file is, and how many rows each sheet has
  readMe.getColumn(1).width = 30;
  readMe.getColumn(2).width = 16;
  readMe.getCell(1, 1).value = `${business.businessName}: all data`;
  readMe.getCell(1, 1).font = { bold: true, size: 14, color: { argb: "FF4338CA" } };
  readMe.getCell(2, 1).value = `Downloaded on ${toISODate(todayDate())}${business.gstin ? `, GSTIN ${business.gstin}` : ""}`;
  readMe.getCell(4, 1).value = "Sheet";
  readMe.getCell(4, 2).value = "Rows";
  readMe.getRow(4).font = { bold: true };
  sheets.forEach(([name, count], i) => {
    readMe.getCell(5 + i, 1).value = name;
    readMe.getCell(5 + i, 2).value = count;
    if (count >= LIMIT) readMe.getCell(5 + i, 3).value = `Only the first ${LIMIT} rows. Download that report by date range for the rest.`;
  });

  return workbookResponse(wb, `all-data-${toISODate(todayDate()).replaceAll("-", "")}.xlsx`);
}
