import type { NextRequest } from "next/server";
import { connection } from "next/server";
import { addSheet, newWorkbook, workbookResponse, type Cell, type Col } from "@/lib/excel";
import { todayDate } from "@/lib/dates";
import {
  buildGstr1,
  buildGstr3b,
  cmp08,
  gstr1Json,
  gstr3bJson,
  kindLabel,
  makePeriod,
  partyRegister,
  periodFromSearch,
  quarterOfMonth,
  rateRows,
  taxRegister,
  type GstDoc,
  type HsnRow,
  type PartyGstRow,
  type Tax,
  sgstLabel,
} from "@/lib/gst-math";
import { gstContext, loadGst } from "@/lib/gst-reports";
import { gstDownloadGuard, jsonDownload } from "@/lib/gst-download";
import { amendmentSheets, amendmentsJson } from "@/lib/gst-amend";
import { applyItcAdjustments, patchGstr3bJson } from "@/lib/gst-itc";
import { amendmentsFor, itcAdjustments } from "@/lib/gst-round2";
import { stateName } from "@/lib/gst";

const REPORTS = ["gstr1", "gstr3b", "ledger", "cmp08"];

const TAX_COLS: Col[] = [
  { header: "Taxable value", type: "money", total: true },
  { header: "IGST", type: "money", total: true },
  { header: "CGST", type: "money", total: true },
  { header: "SGST", type: "money", total: true },
  { header: "Cess", type: "money", total: true },
];
const taxCells = (t: Tax): Cell[] => [t.txval, t.iamt, t.camt, t.samt, t.csamt];
const pos = (c: string) => (c ? `${c}-${stateName(c)}` : "");

function docRows(docs: GstDoc[], withGstin: boolean): Cell[][] {
  return docs.flatMap((d) => rateRows(d).map((r): Cell[] => [...(withGstin ? [d.gstin] : []), d.partyName, d.no, d.date, d.total, pos(d.pos), d.reverseCharge ? "Y" : "N", r.rt, ...taxCells(r)]));
}
const docCols = (withGstin: boolean, no: string): Col[] => [
  ...(withGstin ? [{ header: "GSTIN of recipient", width: 18 }] : []),
  { header: "Party", width: 26 },
  { header: no, width: 16 },
  { header: "Date", type: "date" },
  { header: "Invoice value", type: "money" },
  { header: "Place of supply", width: 20 },
  { header: "Reverse charge" },
  { header: "Rate %", type: "qty" },
  ...TAX_COLS,
];
const noteCols = (withGstin: boolean): Col[] => [...docCols(withGstin, "Note no."), { header: "Original invoice", width: 16 }, { header: "Invoice date", type: "date" }, { header: "Reason code" }];
function noteRows(docs: GstDoc[], withGstin: boolean): Cell[][] {
  return docs.flatMap((d) =>
    rateRows(d).map((r): Cell[] => [...(withGstin ? [d.gstin] : []), d.partyName, d.no, d.date, d.total, pos(d.pos), d.reverseCharge ? "Y" : "N", r.rt, ...taxCells(r), d.refNo ?? "", d.refDate ?? null, d.reasonCode ?? ""]),
  );
}
const hsnCols: Col[] = [{ header: "HSN" }, { header: "Description", width: 26 }, { header: "UQC" }, { header: "Quantity", type: "qty" }, { header: "Rate %", type: "qty" }, ...TAX_COLS];
const hsnRows = (rows: HsnRow[]): Cell[][] => rows.map((h) => [h.hsn, h.desc, h.uqc, h.qty, h.rt, ...taxCells(h)]);
const partyCols: Col[] = [{ header: "Party", width: 28 }, { header: "GSTIN", width: 18 }, { header: "Documents", type: "int" }, ...TAX_COLS];
const partyRows = (rows: PartyGstRow[]): Cell[][] => rows.map((r) => [r.party, r.gstin, r.docs, ...taxCells(r)]);

export async function GET(req: NextRequest, ctx: RouteContext<"/export/gst/[report]">) {
  await connection();
  const denied = await gstDownloadGuard();
  if (denied) return denied;
  const { report } = await ctx.params;
  if (!REPORTS.includes(report)) return new Response("Not found", { status: 404 });
  const sp: Record<string, string> = {};
  req.nextUrl.searchParams.forEach((v, k) => {
    sp[k] = v;
  });
  const json = sp.format === "json";
  let period = periodFromSearch(sp, todayDate());
  if (report === "cmp08" && period.kind === "month") period = makePeriod(period.fy, `Q${quarterOfMonth(period.index)}`)!;
  const g = await gstContext();
  const data = await loadGst(period);
  // union territories without a legislature call the state half of the tax UTGST
  const sg = sgstLabel(g.sellerState);
  const sheet: typeof addSheet = (wb, name, cols, rows, opts) => addSheet(wb, name, cols.map((c) => (c.header === "SGST" ? { ...c, header: sg } : c)), rows, opts);
  const tag = `${report}-${period.fp}`;

  if (report === "gstr1") {
    const r = buildGstr1(data.sales, data.creditNotes, g.sellerState, data.cancelledInvoices, data.advances);
    const am = await amendmentsFor(period);
    if (json) return jsonDownload({ ...gstr1Json(r, g.gstin, period.fp), ...amendmentsJson(am) }, `GSTR1-${g.gstin || "business"}-${period.fp}.json`);
    const wb = newWorkbook();
    const title = `GSTR-1 ${period.label}${g.gstin ? `, GSTIN ${g.gstin}` : ""}`;
    sheet(wb, "b2b", docCols(true, "Invoice no."), docRows(r.b2b, true), { title: `${title}: B2B (4A, 4B, 6B, 6C)` });
    sheet(wb, "b2cl", docCols(false, "Invoice no."), docRows(r.b2cl, false), { title: `${title}: B2C large (5)` });
    sheet(
      wb,
      "b2cs",
      [{ header: "Type" }, { header: "Place of supply", width: 20 }, { header: "Rate %", type: "qty" }, ...TAX_COLS],
      r.b2cs.map((x) => [x.splyTy === "INTRA" ? "Intra-state" : "Inter-state", pos(x.pos), x.rt, ...taxCells(x)]),
      { title: `${title}: B2C small (7)` },
    );
    sheet(wb, "cdnr", noteCols(true), noteRows(r.cdnr, true), { title: `${title}: credit notes, registered (9B)` });
    sheet(wb, "cdnur", noteCols(false), noteRows(r.cdnur, false), { title: `${title}: credit notes, unregistered (9B)` });
    sheet(wb, "exp", docCols(false, "Invoice no."), docRows(r.exp, false), { title: `${title}: exports (6A)` });
    sheet(
      wb,
      "exemp",
      [{ header: "Description", width: 36 }, { header: "Nil rated", type: "money", total: true }, { header: "Exempted", type: "money", total: true }, { header: "Non-GST", type: "money", total: true }],
      r.nil.map((n) => [n.splyTy, n.nil, n.exempt, n.nonGst]),
      { title: `${title}: nil, exempt and non-GST (8)` },
    );
    sheet(wb, "hsn(b2b)", hsnCols, hsnRows(r.hsnB2b), { title: `${title}: HSN summary B2B (12)` });
    sheet(wb, "hsn(b2c)", hsnCols, hsnRows(r.hsnB2c), { title: `${title}: HSN summary B2C (12)` });
    sheet(
      wb,
      "docs",
      [{ header: "Nature of document", width: 30 }, { header: "From", width: 16 }, { header: "To", width: 16 }, { header: "Total", type: "int" }, { header: "Cancelled", type: "int" }, { header: "Net issued", type: "int" }],
      r.docs.map((d) => [d.type, d.from, d.to, d.total, d.cancelled, d.net]),
      { title: `${title}: documents issued (13)` },
    );
    for (const x of amendmentSheets(am)) if (x.rows.length) sheet(wb, x.name, x.cols, x.rows, { title: `${title}: ${x.title}` });
    return workbookResponse(wb, `${tag}.xlsx`);
  }

  if (report === "gstr3b") {
    const r = applyItcAdjustments(buildGstr3b(data, g.sellerState), await itcAdjustments(period));
    if (json) return jsonDownload(patchGstr3bJson(gstr3bJson(r, g.gstin, period.fp), r), `GSTR3B-${g.gstin || "business"}-${period.fp}.json`);
    const wb = newWorkbook();
    const neg = (t: Tax): Tax => ({ txval: 0, iamt: -t.iamt, camt: -t.camt, samt: -t.samt, csamt: -t.csamt });
    sheet(
      wb,
      "GSTR-3B",
      [{ header: "Table", width: 70 }, ...TAX_COLS.map((c) => ({ ...c, total: false }))],
      [
        ["3.1 (a) Outward taxable supplies", ...taxCells(r.a)],
        ["3.1 (b) Zero rated (exports, SEZ)", ...taxCells(r.b)],
        ["3.1 (c) Nil rated and exempted", ...taxCells(r.c)],
        ["3.1 (d) Inward supplies liable to reverse charge", ...taxCells(r.d)],
        ["3.1 (e) Non-GST outward supplies", ...taxCells(r.e)],
        ...r.interUnreg.map((x): Cell[] => [`3.2 Inter-state to unregistered, ${pos(x.pos)}`, x.txval, x.iamt, 0, 0, 0]),
        ...r.interComp.map((x): Cell[] => [`3.2 Inter-state to composition dealers, ${pos(x.pos)}`, x.txval, x.iamt, 0, 0, 0]),
        ["4 (A)(1) Import of goods", ...taxCells(r.itcImport)],
        ["4 (A)(2) Import of services", ...taxCells(r.itcImportServices)],
        ["4 (A)(3) Inward supplies liable to reverse charge", ...taxCells(r.itcReverse)],
        ["4 (A)(5) All other ITC", ...taxCells(r.itcOther)],
        ["4 (B)(1) ITC reversed (rules 38, 42, 43 and section 17(5))", ...taxCells(neg(r.itcReversed))],
        ["4 (B)(2) ITC reversed, others (supplier not paid in 180 days)", ...taxCells(neg(r.itcReversedOthers))],
        ["4 (D)(1) ITC reclaimed, reversed earlier under 4 (B)(2)", ...taxCells(r.itcReclaimed)],
        ["4 (C) Net ITC available", ...taxCells(r.itcNet)],
        ["5 Exempt, nil and composition inward: inter-state / intra-state", r.inwardExempt.inter, r.inwardExempt.intra, 0, 0, 0],
        ["5 Non-GST inward: inter-state / intra-state", r.inwardNonGst.inter, r.inwardNonGst.intra, 0, 0, 0],
        ["6.1 Tax payable", 0, r.setOff.liability.i, r.setOff.liability.c, r.setOff.liability.s, r.setOff.liability.cs],
        ["6.1 Paid in cash (after credit)", 0, r.setOff.cash.i, r.setOff.cash.c, r.setOff.cash.s, r.setOff.cash.cs],
        ["Credit carried forward", 0, r.setOff.balance.i, r.setOff.balance.c, r.setOff.balance.s, r.setOff.balance.cs],
      ],
      { title: `GSTR-3B ${period.label}${g.gstin ? `, GSTIN ${g.gstin}` : ""}` },
    );
    return workbookResponse(wb, `${tag}.xlsx`);
  }

  if (report === "cmp08") {
    const rate = ["1", "2", "5", "6"].includes(sp.rate ?? "") ? Number(sp.rate) : 1;
    const c = cmp08(data.sales, data.creditNotes, data.purchases, rate);
    const wb = newWorkbook();
    sheet(
      wb,
      "CMP-08",
      [{ header: "Description", width: 50 }, { header: "Value", type: "money" }, { header: "IGST", type: "money" }, { header: "CGST", type: "money" }, { header: "SGST", type: "money" }, { header: "Cess", type: "money" }],
      [
        [`Outward supplies at ${rate}%`, c.turnover, 0, c.cgst, c.sgst, 0],
        ["Inward supplies liable to reverse charge", ...taxCells(c.reverseCharge)],
        ["Total tax payable", null, c.reverseCharge.iamt, c.cgst + c.reverseCharge.camt, c.sgst + c.reverseCharge.samt, c.reverseCharge.csamt],
      ],
      { title: `CMP-08 ${period.label}` },
    );
    return workbookResponse(wb, `${tag}.xlsx`);
  }

  // ledger
  if (json) return new Response("Not found", { status: 404 });
  const wb = newWorkbook();
  sheet(
    wb,
    "Tax register",
    [{ header: "Date", type: "date" }, { header: "Type" }, { header: "No.", width: 16 }, { header: "Party", width: 26 }, { header: "GSTIN", width: 18 }, { header: "Taxable value", type: "money" }, { header: "Output tax", type: "money", total: true }, { header: "Input tax", type: "money", total: true }, { header: "Balance", type: "money" }],
    taxRegister(data).map((r) => [r.date, kindLabel(r.kind), r.no, r.party, r.gstin, r.txval, r.output, r.input, r.balance]),
    { title: `GST tax register ${period.label}` },
  );
  sheet(wb, "Sales by party", partyCols, partyRows(partyRegister(data.sales, data.creditNotes)), { title: `Sales by party ${period.label}` });
  sheet(wb, "Purchases by party", partyCols, partyRows(partyRegister([...data.purchases, ...data.expenses], data.debitNotes)), { title: `Purchases by party ${period.label}` });
  return workbookResponse(wb, `${tag}.xlsx`);
}
