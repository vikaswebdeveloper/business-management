import "server-only";
import ExcelJS from "exceljs";

// text starting with these characters would be run as a formula by spreadsheet programs
const FORMULA_START = new RegExp("^[=+@\t\r-]");

export type ColType = "text" | "money" | "qty" | "date" | "int";
export type Col = { header: string; type?: ColType; total?: boolean; width?: number };
export type Cell = string | number | Date | null | undefined;

const FMT: Record<ColType, string | undefined> = {
  text: undefined,
  money: '"₹"#,##,##0.00',
  qty: "#,##0.###",
  date: "dd mmm yyyy",
  int: "0",
};

export function newWorkbook() {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Business Manager";
  wb.created = new Date();
  return wb;
}

export function addSheet(wb: ExcelJS.Workbook, name: string, cols: Col[], rows: Cell[][], opts?: { title?: string }) {
  const ws = wb.addWorksheet(name);
  let r = 1;
  if (opts?.title) {
    ws.getCell(1, 1).value = opts.title;
    ws.getCell(1, 1).font = { bold: true, size: 14, color: { argb: "FF4338CA" } };
    r = 3;
  }
  const headerRow = r;
  cols.forEach((c, i) => {
    const cell = ws.getCell(headerRow, i + 1);
    cell.value = c.header;
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF4F46E5" } };
    cell.alignment = { vertical: "middle", horizontal: c.type === "money" || c.type === "qty" || c.type === "int" ? "right" : "left" };
    ws.getColumn(i + 1).width = c.width ?? (c.type === "text" ? 22 : 16);
  });
  const first = headerRow + 1;
  rows.forEach((row, ri) => {
    row.forEach((v, ci) => {
      const cell = ws.getCell(first + ri, ci + 1);
      // spreadsheet formula injection: text that starts with = + - @ must stay text
      cell.value = typeof v === "string" && FORMULA_START.test(v) ? "'" + v : v === undefined ? null : v;
      const f = FMT[cols[ci]?.type ?? "text"];
      if (f) cell.numFmt = f;
    });
  });
  const last = first + rows.length - 1;
  if (cols.some((c) => c.total)) {
    const tr = last + 1;
    const label = ws.getCell(tr, 1);
    label.value = "Total";
    cols.forEach((c, i) => {
      const cell = ws.getCell(tr, i + 1);
      if (c.total && rows.length > 0) {
        const col = ws.getColumn(i + 1).letter;
        const sum = rows.reduce((s, row) => s + (typeof row[i] === "number" ? (row[i] as number) : 0), 0);
        cell.value = { formula: `SUM(${col}${first}:${col}${last})`, result: sum };
        const f = FMT[c.type ?? "text"];
        if (f) cell.numFmt = f;
      }
      cell.font = { bold: true };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEEF2FF" } };
    });
  }
  ws.views = [{ state: "frozen", ySplit: headerRow }];
  ws.autoFilter = { from: { row: headerRow, column: 1 }, to: { row: headerRow, column: cols.length } };
  return ws;
}

export async function workbookResponse(wb: ExcelJS.Workbook, filename: string): Promise<Response> {
  const buf = await wb.xlsx.writeBuffer();
  return new Response(buf as ArrayBuffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
