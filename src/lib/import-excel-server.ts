import "server-only";
import ExcelJS from "exceljs";
import { InputError } from "@/lib/validate";
import { MAX_BYTES, MAX_ROWS, cellText, parseCsv } from "@/lib/import-excel";

// Reads an uploaded .xlsx or .csv into rows of plain text (src/lib/import-excel.ts checks them).

/** Columns read from a sheet: far more than the templates have, so extra columns are simply ignored. */
const MAX_COLS = 40;

export async function readTable(file: unknown): Promise<string[][]> {
  if (!(file instanceof File) || file.size === 0) throw new InputError("Choose a file to import");
  if (file.size > MAX_BYTES) throw new InputError(`The file is too big. Use a file up to ${MAX_BYTES / 1024 / 1024} MB.`);
  const name = file.name.toLowerCase();
  const buf = Buffer.from(await file.arrayBuffer());
  // an .xlsx file is a zip archive: it starts with "PK"
  const isZip = buf.length > 3 && buf[0] === 0x50 && buf[1] === 0x4b;
  if (name.endsWith(".xls") && !isZip) throw new InputError("Old .xls files cannot be read. In Excel use Save As, Excel Workbook (.xlsx), or CSV.");
  if (name.endsWith(".xlsx") || isZip) {
    if (!isZip) throw new InputError("This is not a valid .xlsx file");
    return readXlsx(buf);
  }
  if (name.endsWith(".csv") || name.endsWith(".txt") || file.type === "text/csv") {
    const text = new TextDecoder("utf-8", { fatal: false }).decode(buf);
    if (text.includes("\u0000")) throw new InputError("This file is not a CSV text file");
    return parseCsv(text);
  }
  throw new InputError("Upload an Excel (.xlsx) or CSV file");
}

async function readXlsx(buf: Buffer): Promise<string[][]> {
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(buf as unknown as ArrayBuffer);
  } catch {
    throw new InputError("The Excel file could not be read. Save it again as .xlsx and retry.");
  }
  // the first sheet that is not the template's instructions
  const ws = wb.worksheets.find((s) => !/^how to fill/i.test(s.name) && s.state !== "hidden") ?? wb.worksheets[0];
  if (!ws) throw new InputError("The Excel file has no sheets");
  // rows that hold values (the heading and a few title rows on top of the data rows)
  if (ws.actualRowCount > MAX_ROWS + 10) throw new InputError(`The file has more than ${MAX_ROWS} rows. Import at most ${MAX_ROWS} at a time.`);
  const rows: string[][] = [];
  // blank rows in between are allowed, so read past them (checkSheet skips empty rows)
  const last = Math.min(ws.rowCount, MAX_ROWS * 4);
  const width = Math.min(ws.columnCount || MAX_COLS, MAX_COLS);
  for (let r = 1; r <= last; r++) {
    const row = ws.getRow(r);
    const cells: string[] = [];
    for (let c = 1; c <= width; c++) cells.push(cellText(row.getCell(c).value));
    rows.push(cells);
  }
  return rows;
}
