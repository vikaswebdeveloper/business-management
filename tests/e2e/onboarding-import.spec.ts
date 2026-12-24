import ExcelJS from "exceljs";
import { expect, test } from "@playwright/test";
import { STAFF_STATE } from "./helpers";
import { pool } from "./mail";

// The setup wizard, importing items and parties from Excel or CSV, and "Download all my data".

test.describe.configure({ mode: "serial" });

async function load(buf: Buffer) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf as unknown as ArrayBuffer);
  return wb;
}

const stamp = Date.now();
const ITEM_A = `Import Shirt ${stamp}`;
const ITEM_B = `Import Delivery ${stamp}`;
const CLIENT = `Import Client ${stamp}`;
const SUPPLIER = `Import Supplier ${stamp}`;

async function cleanup() {
  await pool.query(`DELETE FROM "AuditLog" WHERE summary LIKE 'Imported % from Excel:%'`);
  await pool.query(`DELETE FROM "Item" WHERE name IN ($1, $2)`, [ITEM_A, ITEM_B]);
  await pool.query(`DELETE FROM "Party" WHERE name IN ($1, $2)`, [CLIENT, SUPPLIER]);
}

test.afterAll(cleanup);

test("the item template downloads with its headings and instructions", async ({ page }) => {
  const res = await page.request.get("/export/template/items");
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toContain("spreadsheetml");
  const wb = await load(await res.body());
  const ws = wb.worksheets[0];
  expect(ws.getRow(1).getCell(1).value).toBe("Name");
  expect(ws.getRow(1).getCell(5).value).toBe("GST rate %");
  expect(wb.getWorksheet("How to fill")).toBeTruthy();
});

test("items from a CSV are checked first, then only the valid new rows are imported", async ({ page }) => {
  await page.goto("/settings/import");
  const panel = page.locator('[data-import-panel="items"]');
  const csv = [
    "Name,Unit,HSN code,GST rate %,Selling price,Purchase price,Opening quantity,Opening value,Is service",
    `${ITEM_A},Pcs,6205,5,650,480,40,19200,No`,
    `${ITEM_B},,996511,18,500,,,,Yes`,
    "Grey Fabric,Mtr,5208,5,1,1,,,No", // already in the list: skipped unless updating is ticked
    "Bad Rate Item,Pcs,6205,17,10,5,,,No", // 17% is not a GST rate
  ].join("\n");
  await panel.locator('input[type="file"]').setInputFiles({ name: "items.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });

  const summary = panel.locator("[data-import-summary]");
  await expect(summary).toContainText("4 rows read");
  await expect(summary).toContainText("2 new");
  await expect(summary).toContainText("1 already in your list");
  await expect(summary).toContainText("1 with errors");
  await expect(panel.locator('[data-import-row][data-status="error"]')).toContainText("Choose a valid GST rate");
  // nothing is saved by the preview
  expect((await pool.query(`SELECT count(*)::int AS n FROM "Item" WHERE name = $1`, [ITEM_A])).rows[0].n).toBe(0);

  await panel.locator("[data-import-run]").click();
  await expect(panel.locator("[data-import-result]")).toContainText("2 added, 0 updated, 1 already there, 1 rows with errors");

  const rows = (
    await pool.query(`SELECT name, hsn, "gstRate"::float AS rate, "openingQty"::float AS qty, "isService" FROM "Item" WHERE name IN ($1, $2) ORDER BY name`, [ITEM_B, ITEM_A])
  ).rows;
  expect(rows).toEqual([
    { name: ITEM_B, hsn: "996511", rate: 18, qty: 0, isService: true },
    { name: ITEM_A, hsn: "6205", rate: 5, qty: 40, isService: false },
  ]);
  // the item already in the list kept its price
  const grey = (await pool.query(`SELECT "defaultRate"::float AS rate FROM "Item" WHERE name = 'Grey Fabric' AND "businessId" = (SELECT "businessId" FROM "Item" WHERE name = $1)`, [ITEM_A])).rows[0];
  expect(grey.rate).toBe(69);
  // one line in the activity log for the whole import
  expect((await pool.query(`SELECT count(*)::int AS n FROM "AuditLog" WHERE summary LIKE 'Imported items from Excel:%'`)).rows[0].n).toBe(1);
});

test("clients and suppliers from an Excel file, with the state taken from the GSTIN", async ({ page }) => {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Parties");
  ws.addRow(["Type", "Name", "GSTIN", "State", "Opening balance", "Credit days"]);
  ws.addRow(["Client", CLIENT, "27AAPFU0939F1ZV", "Gujarat", 12500, 45]);
  ws.addRow(["Supplier", SUPPLIER, "", "Gujarat", 0, ""]);
  // a formula cell: only the value Excel saved is used, nothing is run
  ws.getCell("B4").value = { formula: '"Formula "&"Name"', result: "" };
  ws.getCell("A4").value = "Client";
  const buffer = Buffer.from(await wb.xlsx.writeBuffer());

  await page.goto("/settings/import");
  const panel = page.locator('[data-import-panel="parties"]');
  await panel.locator('input[type="file"]').setInputFiles({ name: "parties.xlsx", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", buffer });
  await expect(panel.locator("[data-import-summary]")).toContainText("2 new");
  await expect(panel.locator('[data-import-row][data-status="error"]')).toContainText("Name is required");
  await panel.locator("[data-import-run]").click();
  await expect(panel.locator("[data-import-result]")).toContainText("2 added");

  const rows = (await pool.query(`SELECT type, name, "stateCode", state, "gstType", "openingBalance"::float AS ob, "creditDays" FROM "Party" WHERE name IN ($1, $2) ORDER BY type`, [CLIENT, SUPPLIER])).rows;
  expect(rows).toEqual([
    { type: "CLIENT", name: CLIENT, stateCode: "27", state: "Maharashtra", gstType: "REGULAR", ob: 12500, creditDays: 45 },
    { type: "SUPPLIER", name: SUPPLIER, stateCode: "24", state: "Gujarat", gstType: "UNREGISTERED", ob: 0, creditDays: 30 },
  ]);
});

test("a file that is not a spreadsheet is refused with a clear message", async ({ page }) => {
  await page.goto("/settings/import");
  const panel = page.locator('[data-import-panel="items"]');
  await panel.locator('input[type="file"]').setInputFiles({ name: "photo.png", mimeType: "image/png", buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47]) });
  await expect(panel.getByRole("alert")).toContainText("Excel (.xlsx) or CSV");
});

test("download all my data gives one Excel file with a sheet per kind of record", async ({ page }) => {
  const res = await page.request.get("/export/all");
  expect(res.status()).toBe(200);
  expect(res.headers()["content-disposition"]).toContain("all-data-");
  const wb = await load(await res.body());
  const names = wb.worksheets.map((w) => w.name);
  for (const n of ["Read me", "Items", "Clients and suppliers", "Sales", "Sale lines", "Purchases", "Payments", "Expenses", "Journal vouchers", "Quotations and orders"]) expect(names).toContain(n);
  const parties: string[] = [];
  wb.getWorksheet("Clients and suppliers")!.eachRow((row) => parties.push(String(row.getCell(2).value)));
  expect(parties).toContain("Patel Fashion House");
  // only this business: the shop business's own clients are not in it
  const other = (await pool.query(`SELECT p.name FROM "Party" p JOIN "Business" b ON b.id = p."businessId" WHERE b.name = 'Sai Kirana Store' LIMIT 1`)).rows[0];
  if (other) expect(parties).not.toContain(other.name);
});

test("the setup wizard resumes, checks the GSTIN and lets a step be skipped", async ({ page }) => {
  await page.goto("/setup");
  await expect(page.getByRole("heading", { name: "Set up your business" })).toBeVisible();
  await expect(page.locator("[data-setup-steps] a")).toHaveCount(6);

  await page.goto("/setup?step=business");
  const form = page.locator('[data-setup-form="business"]');
  await expect(form.getByLabel("Business name")).toHaveValue("Shree Laxmi Trading Co.");
  await form.getByLabel("GSTIN").fill("27AAPFU0939F1ZA");
  await expect(form.locator('[data-gstin-check="bad"]')).toBeVisible();
  await form.getByRole("button", { name: "Save and continue" }).click();
  await expect(form.getByRole("alert")).toContainText("GSTIN is not valid");

  await form.locator("[data-setup-skip]").click();
  await expect(page).toHaveURL(/step=invoice/);
  await expect(page.locator('[data-setup-form="invoice"]')).toContainText("/0001");

  await page.goto("/setup?step=items");
  await expect(page.locator("[data-setup-count]")).toContainText("items so far");
  await expect(page.locator('[data-import-panel="items"]')).toBeVisible();
  await page.locator("[data-setup-continue]").click();
  await expect(page).toHaveURL(/step=parties/);
});

test.describe("staff", () => {
  test.use({ storageState: STAFF_STATE });

  test("cannot import, download everything or open the wizard", async ({ page }) => {
    expect((await page.request.get("/export/all")).status()).toBe(403);
    expect((await page.request.get("/export/template/items")).status()).toBe(403);
    await page.goto("/setup");
    await expect(page.getByRole("heading", { name: "Set up your business" })).toHaveCount(0);
    await page.goto("/settings/import");
    await expect(page.locator("[data-import-panel]")).toHaveCount(0);
  });
});
