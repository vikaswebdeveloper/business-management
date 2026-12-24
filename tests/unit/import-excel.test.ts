import { describe, expect, it } from "vitest";
import { ITEM_COLUMNS, MAX_ROWS, PARTY_COLUMNS, cellText, checkSheet, itemFromRow, mapHeaders, parseCsv, partyFromRow, stateCodeFrom } from "@/lib/import-excel";
import { InputError } from "@/lib/validate";

const err = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    if (e instanceof InputError) return e.message;
    throw e;
  }
  return null;
};

describe("headings", () => {
  it("matches headings without case, spaces or punctuation, and accepts other names", () => {
    const m = mapHeaders(["Item Name", "HSN/SAC", "GST %", "Sale Price", "Colour"], ITEM_COLUMNS);
    expect(m.index).toEqual({ name: 0, hsn: 1, gstRate: 2, defaultRate: 3 });
    expect(m.ignored).toEqual(["Colour"]);
    expect(m.missing).toEqual([]);
  });

  it("reports a required column that is missing", () => {
    expect(mapHeaders(["Name", "Phone"], PARTY_COLUMNS).missing).toEqual(["Type"]);
  });
});

describe("cell values", () => {
  it("never runs formulas: only the saved result is used", () => {
    expect(cellText({ formula: "HYPERLINK(\"http://x\")", result: "Shirt" })).toBe("Shirt");
    expect(cellText({ sharedFormula: "A1*2", result: 40 })).toBe("40");
    expect(cellText({ formula: "1/0", result: { error: "#DIV/0!" } })).toBe("");
  });

  it("reads rich text, links, numbers, dates and booleans as text", () => {
    expect(cellText({ richText: [{ text: "Cot" }, { text: "ton" }] })).toBe("Cotton");
    expect(cellText({ text: "Patel Traders", hyperlink: "mailto:a@b.c" })).toBe("Patel Traders");
    expect(cellText(0.1 + 0.2)).toBe("0.3");
    expect(cellText(9825011111)).toBe("9825011111");
    expect(cellText(new Date(Date.UTC(2026, 3, 1)))).toBe("2026-04-01");
    expect(cellText(true)).toBe("Yes");
    expect(cellText(null)).toBe("");
  });
});

describe("CSV", () => {
  it("reads quotes, commas inside quotes, doubled quotes and CRLF", () => {
    expect(parseCsv('Name,Address\r\n"Patel, Sons","12 ""A"" Road"\r\nShah,Surat\r\n')).toEqual([
      ["Name", "Address"],
      ["Patel, Sons", '12 "A" Road'],
      ["Shah", "Surat"],
    ]);
  });

  it("finds a semicolon or tab separator and drops the byte order mark", () => {
    expect(parseCsv("\uFEFFName;GST rate %\nShirt;5")).toEqual([
      ["Name", "GST rate %"],
      ["Shirt", "5"],
    ]);
    expect(parseCsv("Name\tUnit\nShirt\tPcs")).toEqual([
      ["Name", "Unit"],
      ["Shirt", "Pcs"],
    ]);
  });
});

describe("item rows", () => {
  it("reads a full row with the same rules as the item form", () => {
    const it1 = itemFromRow({
      name: "Cotton Shirt",
      unit: "Pcs",
      hsn: "6205",
      gstRate: "5%",
      cessRate: "",
      taxability: "taxable",
      defaultRate: "₹650",
      purchaseRate: "Rs. 1,480.50",
      rateIncludesTax: "No",
      openingQty: "40",
      openingValue: "19,200",
      lowStockLevel: "10",
      isService: "",
    });
    expect(it1).toMatchObject({ name: "Cotton Shirt", unit: "Pcs", hsn: "6205", gstRate: "5", taxability: "TAXABLE", defaultRate: "650", purchaseRate: "1480.50", openingQty: "40", openingValue: "19200", isService: false, rateIncludesTax: false });
  });

  it("defaults the unit, GST rate and taxability, and leaves opening stock out when not given", () => {
    const it1 = itemFromRow({ name: "Packing" });
    expect(it1).toMatchObject({ unit: "Pcs", gstRate: "0", taxability: "TAXABLE" });
    expect("openingQty" in it1).toBe(false);
  });

  it("gives a service no stock", () => {
    expect(itemFromRow({ name: "Delivery charges", hsn: "996511", gstRate: "18", isService: "Yes", openingQty: "5", openingValue: "100" })).toMatchObject({ isService: true, openingQty: "0", openingValue: "0" });
  });

  it("refuses what the item form refuses", () => {
    expect(err(() => itemFromRow({ name: "" }))).toMatch(/Name is required/);
    expect(err(() => itemFromRow({ name: "A", hsn: "12" }))).toMatch(/HSN/);
    expect(err(() => itemFromRow({ name: "A", gstRate: "17" }))).toMatch(/GST rate/);
    expect(err(() => itemFromRow({ name: "A", defaultRate: "-5" }))).toMatch(/positive/);
    expect(err(() => itemFromRow({ name: "A", taxability: "maybe" }))).toMatch(/Taxability/);
    expect(err(() => itemFromRow({ name: "A", isService: "perhaps" }))).toMatch(/Yes or No/);
    expect(err(() => itemFromRow({ name: "A", openingValue: "100" }))).toMatch(/opening quantity/);
  });
});

describe("party rows", () => {
  it("takes the state and GST type from a valid GSTIN", () => {
    const p = partyFromRow({ type: "Customer", name: "Mumbai Traders", gstin: "27aapfu0939f1zv", state: "Gujarat", openingBalance: "12,500", creditDays: "" });
    expect(p).toMatchObject({ type: "CLIENT", gstin: "27AAPFU0939F1ZV", gstType: "REGULAR", stateCode: "27", state: "Maharashtra", openingBalance: "12500", creditDays: 30 });
  });

  it("reads unregistered parties with a state name or code", () => {
    expect(partyFromRow({ type: "supplier", name: "Local Mill", state: "24" })).toMatchObject({ type: "SUPPLIER", gstType: "UNREGISTERED", gstin: null, stateCode: "24", state: "Gujarat" });
    expect(partyFromRow({ type: "Sundry Debtors", name: "Walk-in", gstType: "Consumer", state: "Gujarat (24)" })).toMatchObject({ type: "CLIENT", gstType: "CONSUMER", stateCode: "24" });
  });

  it("refuses what the party form refuses", () => {
    expect(err(() => partyFromRow({ type: "friend", name: "A" }))).toMatch(/Client or Supplier/);
    expect(err(() => partyFromRow({ type: "client", name: "A", gstin: "27AAPFU0939F1ZA" }))).toMatch(/GSTIN is not valid/);
    expect(err(() => partyFromRow({ type: "client", name: "A", gstType: "Regular" }))).toMatch(/GSTIN of a registered party/);
    expect(err(() => partyFromRow({ type: "client", name: "A", state: "Atlantis" }))).toMatch(/Unknown state/);
    expect(err(() => partyFromRow({ type: "client", name: "A", pincode: "12" }))).toMatch(/PIN/);
    expect(err(() => partyFromRow({ type: "client", name: "A", creditDays: "400" }))).toMatch(/Credit days/);
  });

  it("knows state codes and names", () => {
    expect(stateCodeFrom("7")).toBe("07");
    expect(stateCodeFrom("tamil nadu")).toBe("33");
    expect(stateCodeFrom("")).toBe("");
  });
});

describe("whole sheet", () => {
  it("finds the heading row under a title, skips empty rows and numbers rows as the sheet does", () => {
    const sheet = checkSheet("items", [
      ["My price list"],
      [],
      ["Name", "GST rate %", "Selling price"],
      ["Shirt", "5", "650"],
      [],
      ["Trouser", "17", "900"],
      ["shirt", "12", "700"],
    ]);
    expect(sheet.rows.map((r) => [r.line, r.name, r.error])).toEqual([
      [4, "Shirt", null],
      [6, "Trouser", "Choose a valid GST rate"],
      [7, "shirt", "Same name as row 4"],
    ]);
  });

  it("lets a client and a supplier share a name", () => {
    const sheet = checkSheet("parties", [
      ["Type", "Name"],
      ["Client", "Shah & Co"],
      ["Supplier", "Shah & Co"],
    ]);
    expect(sheet.rows.every((r) => r.error === null)).toBe(true);
  });

  it("refuses a file without a Name heading, a missing required column, or too many rows", () => {
    expect(err(() => checkSheet("items", [["Product code", "Price"], ["A1", "5"]]))).toMatch(/No heading row with a Name column/);
    expect(err(() => checkSheet("parties", [["Name", "Phone"], ["A", "1"]]))).toMatch(/no Type column/);
    const big = [["Name"], ...Array.from({ length: MAX_ROWS + 1 }, (_, i) => [`Item ${i}`])];
    expect(err(() => checkSheet("items", big))).toMatch(/at most 5000/);
  });
});
