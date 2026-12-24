// Excel / CSV import of items and parties: the column layout, reading cell values, and checking each row with the same
// rules as the item and party forms (src/lib/gst-input.ts, src/lib/validate.ts). Pure functions, no database, so the
// server action (src/app/import-actions.ts) and the unit tests share them.
import { InputError, decimal, intId, str } from "@/lib/validate";
import { parseItemExtra, parseItemGst, parseItemOpening, parsePartyGst } from "@/lib/gst-input";
import { GST_STATES, stateCodeOf, type PartyGstType, type Taxability } from "@/lib/gst";

export type ImportKind = "items" | "parties";
export const IMPORT_KINDS: readonly ImportKind[] = ["items", "parties"];

/** Most rows one file may have, and the biggest file accepted (the hosting platform caps a request at 4.5 MB). */
export const MAX_ROWS = 5000;
export const MAX_BYTES = 4 * 1024 * 1024;

export type ColumnDef = {
  key: string;
  header: string;
  /** other headings accepted for this column (compared without case, spaces or punctuation) */
  aliases: string[];
  required?: boolean;
  /** what may be typed, shown in the template's instructions */
  hint: string;
  examples: [string, string];
};

export const ITEM_COLUMNS: ColumnDef[] = [
  { key: "name", header: "Name", aliases: ["item name", "item", "product", "product name", "name of item"], required: true, hint: "Product or service name. Must be unique.", examples: ["Cotton Shirt", "Delivery charges"] },
  { key: "unit", header: "Unit", aliases: ["uom", "units", "unit of measure"], hint: "Pcs, Kg, Box, Mtr ... (Pcs when empty)", examples: ["Pcs", "Nos"] },
  { key: "hsn", header: "HSN code", aliases: ["hsn", "sac", "hsn sac", "hsn sac code", "hsn code sac code"], hint: "4, 6 or 8 digits (SAC for services)", examples: ["6205", "996511"] },
  { key: "hsnDescription", header: "HSN description", aliases: ["description", "hsn desc"], hint: "Short description for the HSN summary (optional)", examples: ["Men's shirts of cotton", "Road transport of goods"] },
  { key: "gstRate", header: "GST rate %", aliases: ["gst", "gst rate", "gst percent", "tax rate", "igst rate", "rate of tax"], hint: "0, 0.25, 3, 5, 12, 18, 28 or 40", examples: ["5", "18"] },
  { key: "cessRate", header: "Cess %", aliases: ["cess", "cess rate"], hint: "Cess in percent (0 when empty)", examples: ["0", "0"] },
  { key: "taxability", header: "Taxability", aliases: ["tax type", "gst applicable", "taxable"], hint: "Taxable, Exempt, Nil rated or Non-GST (Taxable when empty)", examples: ["Taxable", "Taxable"] },
  { key: "defaultRate", header: "Selling price", aliases: ["sale price", "sales price", "selling rate", "sale rate", "sales rate"], hint: "Price you sell at, in rupees", examples: ["650", "500"] },
  { key: "purchaseRate", header: "Purchase price", aliases: ["purchase rate", "cost price", "buying price", "cost"], hint: "Price you buy at, in rupees", examples: ["480", "0"] },
  { key: "rateIncludesTax", header: "Price includes GST", aliases: ["inclusive of tax", "rate includes tax", "price includes tax", "incl gst", "tax inclusive"], hint: "Yes or No (No when empty)", examples: ["No", "No"] },
  { key: "openingQty", header: "Opening quantity", aliases: ["opening qty", "opening stock", "opening stock qty", "stock in hand"], hint: "Stock you have today (not for services)", examples: ["40", ""] },
  { key: "openingValue", header: "Opening value", aliases: ["opening stock value", "stock value", "opening amount"], hint: "Cost of that stock in rupees", examples: ["19200", ""] },
  { key: "lowStockLevel", header: "Low stock level", aliases: ["reorder level", "minimum stock", "min stock", "low stock alert"], hint: "Warn when stock falls to this", examples: ["10", ""] },
  { key: "isService", header: "Is service", aliases: ["service", "is a service", "goods or service"], hint: "Yes for services (no stock), else No", examples: ["No", "Yes"] },
];

export const PARTY_COLUMNS: ColumnDef[] = [
  { key: "type", header: "Type", aliases: ["party type", "client or supplier", "customer or supplier", "group", "under"], required: true, hint: "Client or Supplier", examples: ["Client", "Supplier"] },
  { key: "name", header: "Name", aliases: ["party name", "party", "client name", "customer name", "supplier name", "ledger name"], required: true, hint: "Business or person name", examples: ["Patel Traders", "Shree Ram Mills"] },
  { key: "phone", header: "Phone", aliases: ["mobile", "mobile no", "phone no", "contact", "contact no"], hint: "Mobile or landline", examples: ["9825011111", "9876543210"] },
  { key: "gstin", header: "GSTIN", aliases: ["gst no", "gst number", "gstin uin", "gstin no"], hint: "15 characters; leave empty if not registered", examples: ["24AAACP1234F1Z1", ""] },
  { key: "gstType", header: "GST type", aliases: ["registration type", "gst registration type", "gst category"], hint: "Regular, Composition, Unregistered, Consumer, SEZ, Overseas or UIN", examples: ["Regular", "Unregistered"] },
  { key: "state", header: "State", aliases: ["state name", "state code", "place of supply"], hint: "State name or 2 digit code (taken from the GSTIN when there is one)", examples: ["Gujarat", "Maharashtra"] },
  { key: "city", header: "City", aliases: ["town", "place"], hint: "City or town", examples: ["Surat", "Bhiwandi"] },
  { key: "address", header: "Address", aliases: ["full address", "address line"], hint: "Street address", examples: ["12 Ring Road", "Plot 7 MIDC"] },
  { key: "pincode", header: "PIN code", aliases: ["pin", "pincode", "postal code", "zip"], hint: "6 digits", examples: ["395002", "421302"] },
  { key: "openingBalance", header: "Opening balance", aliases: ["opening", "opening balance amount", "balance"], hint: "Clients: amount they owe you. Suppliers: amount you owe them.", examples: ["12500", "0"] },
  { key: "creditDays", header: "Credit days", aliases: ["credit period", "payment days", "due days"], hint: "0 to 365 (30 when empty)", examples: ["30", "45"] },
];

export const columnsFor = (kind: ImportKind) => (kind === "items" ? ITEM_COLUMNS : PARTY_COLUMNS);

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Which column of the sheet holds which field. Unknown headings are reported, not fatal. */
export function mapHeaders(headers: string[], cols: ColumnDef[]): { index: Record<string, number>; missing: string[]; ignored: string[] } {
  const lookup = new Map<string, string>();
  for (const c of cols) for (const h of [c.header, c.key, ...c.aliases]) if (!lookup.has(norm(h))) lookup.set(norm(h), c.key);
  const index: Record<string, number> = {};
  const ignored: string[] = [];
  headers.forEach((h, i) => {
    const n = norm(h);
    if (!n) return;
    const key = lookup.get(n);
    if (key && index[key] === undefined) index[key] = i;
    else ignored.push(h.trim());
  });
  const missing = cols.filter((c) => c.required && index[c.key] === undefined).map((c) => c.header);
  return { index, missing, ignored };
}

/**
 * A cell as plain text. Formulas are never run: only the value Excel saved with them is used. Rich text, links and
 * dates are turned into their text; error cells become empty.
 */
export function cellText(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "string") return v.trim();
  if (typeof v === "number") {
    if (!Number.isFinite(v)) return "";
    return Number.isInteger(v) ? String(v) : String(Math.round(v * 1e6) / 1e6);
  }
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? "" : v.toISOString().slice(0, 10);
  if (typeof v === "object") {
    const o = v as Record<string, unknown>;
    if (Array.isArray(o.richText)) return (o.richText as { text?: string }[]).map((r) => r.text ?? "").join("").trim();
    if ("formula" in o || "sharedFormula" in o) return cellText(o.result);
    if ("error" in o) return "";
    if (typeof o.text === "string") return o.text.trim();
    if ("result" in o) return cellText(o.result);
  }
  return "";
}

/** Reads CSV text (comma, semicolon or tab separated, quotes as in Excel's CSV). */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, "");
  const firstLine = src.slice(0, src.search(/\r?\n|$/));
  const counts = { ",": 0, ";": 0, "\t": 0 } as Record<string, number>;
  let q = false;
  for (const ch of firstLine) {
    if (ch === '"') q = !q;
    else if (!q && ch in counts) counts[ch]++;
  }
  const best = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
  const sep = best[1] > 0 ? best[0] : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += ch;
      continue;
    }
    if (ch === '"' && cell === "") quoted = true;
    else if (ch === sep) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.map((r) => r.map((c) => c.trim()));
}

// ------------------------------------------------------------------ value spelling

function yesNo(v: string, label: string): boolean {
  const s = norm(v);
  if (!s || ["no", "n", "false", "0", "off"].includes(s)) return false;
  if (["yes", "y", "true", "1", "on"].includes(s)) return true;
  throw new InputError(`${label} must be Yes or No`);
}

/** "18%", "18 %", "₹1,250.50" and "1,25,000" become plain numbers. */
const plainNumber = (v: string) => v.replace(/[₹%,\s]/g, "").replace(/^rs\.?/i, "");

const TAXABILITY: Record<string, Taxability> = { taxable: "TAXABLE", exempt: "EXEMPT", exempted: "EXEMPT", nil: "NIL", nilrated: "NIL", nongst: "NON_GST", nongstsupply: "NON_GST", outsidegst: "NON_GST" };
const GST_TYPES: Record<string, PartyGstType> = {
  regular: "REGULAR",
  registered: "REGULAR",
  registeredregular: "REGULAR",
  composition: "COMPOSITION",
  registeredcomposition: "COMPOSITION",
  unregistered: "UNREGISTERED",
  unregisteredbusiness: "UNREGISTERED",
  consumer: "CONSUMER",
  sez: "SEZ",
  sezunit: "SEZ",
  overseas: "OVERSEAS",
  export: "OVERSEAS",
  import: "OVERSEAS",
  uin: "UIN",
  uinholder: "UIN",
};
const PARTY_TYPES: Record<string, "CLIENT" | "SUPPLIER"> = {
  client: "CLIENT",
  customer: "CLIENT",
  debtor: "CLIENT",
  sundrydebtor: "CLIENT",
  sundrydebtors: "CLIENT",
  buyer: "CLIENT",
  supplier: "SUPPLIER",
  vendor: "SUPPLIER",
  creditor: "SUPPLIER",
  sundrycreditor: "SUPPLIER",
  sundrycreditors: "SUPPLIER",
  seller: "SUPPLIER",
};

/** State code from a code ("24", "7"), a name ("Gujarat") or "Gujarat (24)". Empty when not given. */
export function stateCodeFrom(v: string): string {
  const s = v.trim();
  if (!s) return "";
  const digits = s.match(/^\d{1,2}$/) ?? s.match(/\((\d{1,2})\)\s*$/);
  if (digits) {
    const code = (digits[1] ?? digits[0]).padStart(2, "0");
    if (code in GST_STATES) return code;
  }
  const name = s.replace(/\(\d{1,2}\)\s*$/, "").trim();
  const code = stateCodeOf(name);
  if (code) return code;
  throw new InputError(`Unknown state "${s.slice(0, 40)}"`);
}

// ------------------------------------------------------------------ rows

export type ItemImport = {
  name: string;
  unit: string;
  defaultRate: string;
  purchaseRate: string;
  lowStockLevel: string;
  hsn: string | null;
  gstRate: string;
  cessRate: string;
  taxability: Taxability;
  rateIncludesTax: boolean;
  hsnDescription: string | null;
  isService: boolean;
  cessPerUnit: string;
  /** null: the file has no opening stock for this row (an update keeps what is saved) */
  openingQty?: string;
  openingValue?: string;
};

export type PartyImport = {
  type: "CLIENT" | "SUPPLIER";
  name: string;
  phone: string | null;
  city: string | null;
  state: string | null;
  address: string | null;
  openingBalance: string;
  creditDays: number;
  gstType: PartyGstType;
  gstin: string | null;
  stateCode: string | null;
  pincode: string | null;
};

type Rec = Record<string, string>;

/** Checks one item row with the item form's rules. Throws InputError with a readable message. */
export function itemFromRow(r: Rec): ItemImport {
  const fd = new FormData();
  fd.set("name", r.name ?? "");
  fd.set("unit", r.unit ?? "");
  fd.set("hsn", r.hsn ?? "");
  fd.set("hsnDescription", r.hsnDescription ?? "");
  fd.set("gstRate", plainNumber(r.gstRate ?? "") || "0");
  fd.set("cessRate", plainNumber(r.cessRate ?? "") || "0");
  const tx = norm(r.taxability ?? "");
  if (tx && !TAXABILITY[tx]) throw new InputError("Taxability must be Taxable, Exempt, Nil rated or Non-GST");
  fd.set("taxability", tx ? TAXABILITY[tx] : "TAXABLE");
  fd.set("defaultRate", plainNumber(r.defaultRate ?? ""));
  fd.set("purchaseRate", plainNumber(r.purchaseRate ?? ""));
  fd.set("lowStockLevel", plainNumber(r.lowStockLevel ?? ""));
  if (yesNo(r.rateIncludesTax ?? "", "Price includes GST")) fd.set("rateIncludesTax", "on");
  const isService = yesNo(r.isService ?? "", "Is service");
  if (isService) fd.set("isService", "on");
  const hasOpening = !!((r.openingQty ?? "").trim() || (r.openingValue ?? "").trim());
  if (hasOpening) {
    fd.set("openingQty", plainNumber(r.openingQty ?? ""));
    fd.set("openingValue", plainNumber(r.openingValue ?? ""));
  }

  const name = str(fd, "name", true);
  if (name.length > 120) throw new InputError("Name can have at most 120 characters");
  const unit = (str(fd, "unit") ?? "Pcs").slice(0, 20);
  const extra = parseItemExtra(fd);
  const opening = parseItemOpening(fd, extra.isService);
  return {
    name,
    unit,
    defaultRate: decimal(fd, "defaultRate"),
    purchaseRate: decimal(fd, "purchaseRate"),
    lowStockLevel: decimal(fd, "lowStockLevel"),
    ...parseItemGst(fd),
    ...extra,
    ...(opening ?? {}),
  };
}

/** Checks one client or supplier row with the party form's rules. Throws InputError with a readable message. */
export function partyFromRow(r: Rec): PartyImport {
  const t = norm(r.type ?? "");
  const type = PARTY_TYPES[t];
  if (!type) throw new InputError("Type must be Client or Supplier");
  const fd = new FormData();
  for (const k of ["name", "phone", "city", "address", "gstin", "pincode"]) fd.set(k, r[k] ?? "");
  const gt = norm(r.gstType ?? "");
  if (gt && !GST_TYPES[gt]) throw new InputError("GST type must be Regular, Composition, Unregistered, Consumer, SEZ, Overseas or UIN");
  if (gt) fd.set("gstType", GST_TYPES[gt]);
  const code = stateCodeFrom(r.state ?? "");
  if (code) fd.set("stateCode", code);
  fd.set("creditDays", plainNumber(r.creditDays ?? ""));

  const name = str(fd, "name", true);
  if (name.length > 120) throw new InputError("Name can have at most 120 characters");
  const creditDays = intId(fd, "creditDays") ?? 30;
  if (creditDays < 0 || creditDays > 365) throw new InputError("Credit days must be between 0 and 365");
  const rawOpening = plainNumber(r.openingBalance ?? "");
  const openingNum = rawOpening ? Number(rawOpening) : 0;
  if (!Number.isFinite(openingNum) || Math.abs(openingNum) > 999_999_999) throw new InputError("Opening balance must be a number");
  const phone = str(fd, "phone");
  if (phone && phone.length > 30) throw new InputError("Phone is too long");
  const gst = parsePartyGst(fd);
  return {
    type,
    name,
    phone,
    city: str(fd, "city"),
    state: gst.stateCode && gst.stateCode in GST_STATES && gst.stateCode !== "96" ? GST_STATES[gst.stateCode] : null,
    address: str(fd, "address"),
    openingBalance: rawOpening ? String(openingNum) : "0",
    creditDays,
    ...gst,
  };
}

export type CheckedRow<T> = { line: number; name: string; label: string; data: T | null; error: string | null };
export type CheckedSheet<T> = { rows: CheckedRow<T>[]; ignored: string[] };

/** The key two rows must not share: the item name, or the party type and name (without case). */
export const nameKey = (kind: ImportKind, name: string, type?: string) => (kind === "items" ? "" : `${type ?? ""}:`) + name.trim().toLowerCase();

/**
 * Finds the heading row (the first row with a Name column, within the first 10 rows), then checks every row below it.
 * Empty rows are skipped; a name used twice in the file is an error on the later row.
 */
export function checkSheet(kind: "items", table: string[][]): CheckedSheet<ItemImport>;
export function checkSheet(kind: "parties", table: string[][]): CheckedSheet<PartyImport>;
export function checkSheet(kind: ImportKind, table: string[][]): CheckedSheet<ItemImport | PartyImport>;
export function checkSheet(kind: ImportKind, table: string[][]): CheckedSheet<ItemImport | PartyImport> {
  const cols = columnsFor(kind);
  let headerAt = -1;
  let mapped: ReturnType<typeof mapHeaders> | null = null;
  for (let i = 0; i < Math.min(table.length, 10); i++) {
    const m = mapHeaders(table[i] ?? [], cols);
    if (m.index.name !== undefined) {
      headerAt = i;
      mapped = m;
      break;
    }
  }
  if (!mapped) throw new InputError("No heading row with a Name column was found. Download the template and keep its first row.");
  if (mapped.missing.length) throw new InputError(`The file has no ${mapped.missing.join(", ")} column`);

  const body = table.slice(headerAt + 1);
  const filled = body.filter((r) => r.some((c) => (c ?? "").trim() !== "")).length;
  if (filled > MAX_ROWS) throw new InputError(`The file has ${filled} rows. Import at most ${MAX_ROWS} at a time.`);

  const seen = new Map<string, number>();
  const rows: CheckedRow<ItemImport | PartyImport>[] = [];
  body.forEach((cells, i) => {
    if (!cells.some((c) => (c ?? "").trim() !== "")) return;
    const line = headerAt + i + 2; // the row number as the spreadsheet shows it
    const rec: Rec = {};
    for (const [key, at] of Object.entries(mapped.index)) rec[key] = (cells[at] ?? "").trim();
    const name = (rec.name ?? "").slice(0, 120);
    try {
      const data = kind === "items" ? itemFromRow(rec) : partyFromRow(rec);
      const type = kind === "parties" ? (data as PartyImport).type : undefined;
      const key = nameKey(kind, data.name, type);
      const first = seen.get(key);
      if (first !== undefined) throw new InputError(`Same name as row ${first}`);
      seen.set(key, line);
      rows.push({ line, name: data.name, label: type === "CLIENT" ? "Client" : type === "SUPPLIER" ? "Supplier" : "", data, error: null });
    } catch (e) {
      if (!(e instanceof InputError)) throw e;
      rows.push({ line, name, label: kind === "parties" ? rec.type ?? "" : "", data: null, error: e.message });
    }
  });
  return { rows, ignored: mapped.ignored };
}
