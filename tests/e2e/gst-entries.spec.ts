import { expect, test, type Page } from "@playwright/test";
import { choose } from "./helpers";
import { pool } from "./mail";
import { gstinCheckDigit } from "../../src/lib/gst";

// GST on sales: CGST and SGST inside the state, IGST to another state, numbered tax invoices and the printed invoice.

test.describe.configure({ mode: "serial" });

const OWN_GSTIN = "24AAPFU0939F1Z" + gstinCheckDigit("24AAPFU0939F1Z");
const OTHER_GSTIN = "27AAPFU0939F1ZV";
const ITEM = "Grey Fabric";
const IN_STATE = "Patel Fashion House";

let businessId = 0;
let outClient = "";
const created: number[] = [];
let saved: { item: Record<string, unknown>; inState: Record<string, unknown>; out: Record<string, unknown>; settings: { key: string; value: string }[] };

async function setSetting(key: string, value: string) {
  const r = await pool.query(`UPDATE "Setting" SET value = $3 WHERE "businessId" = $1 AND key = $2`, [businessId, key, value]);
  if (!r.rowCount) await pool.query(`INSERT INTO "Setting" ("businessId", key, value) VALUES ($1, $2, $3)`, [businessId, key, value]);
}

test.beforeAll(async () => {
  businessId = (await pool.query(`SELECT "businessId" FROM "User" WHERE username = 'owner'`)).rows[0].businessId;
  const item = (await pool.query(`SELECT id, hsn, "gstRate" FROM "Item" WHERE "businessId" = $1 AND name = $2`, [businessId, ITEM])).rows[0];
  const inState = (await pool.query(`SELECT id, "gstType", gstin, "stateCode" FROM "Party" WHERE "businessId" = $1 AND name = $2`, [businessId, IN_STATE])).rows[0];
  const out = (
    await pool.query(`SELECT id, name, "gstType", gstin, "stateCode" FROM "Party" WHERE "businessId" = $1 AND type = 'CLIENT' AND name <> $2 AND active ORDER BY id LIMIT 1`, [businessId, IN_STATE])
  ).rows[0];
  outClient = out.name;
  const settings = (await pool.query(`SELECT key, value FROM "Setting" WHERE "businessId" = $1 AND key IN ('gstin', 'gstScheme', 'gstState')`, [businessId])).rows;
  saved = { item, inState, out, settings };
  await setSetting("gstin", OWN_GSTIN);
  await setSetting("gstScheme", "REGULAR");
  await setSetting("gstState", "24");
  await pool.query(`UPDATE "Item" SET hsn = '5208', "gstRate" = 18 WHERE id = $1`, [item.id]);
  await pool.query(`UPDATE "Party" SET "gstType" = 'UNREGISTERED', gstin = NULL, "stateCode" = '24' WHERE id = $1`, [inState.id]);
  await pool.query(`UPDATE "Party" SET "gstType" = 'REGULAR', gstin = $2, "stateCode" = '27' WHERE id = $1`, [out.id, OTHER_GSTIN]);
});

test.afterAll(async () => {
  if (created.length) {
    await pool.query(`DELETE FROM "AuditLog" WHERE entity = 'outgoing' AND "entityId" = ANY($1)`, [created]);
    await pool.query(`DELETE FROM "Outgoing" WHERE id = ANY($1)`, [created]);
  }
  await pool.query(`UPDATE "Item" SET hsn = $2, "gstRate" = $3 WHERE id = $1`, [saved.item.id, saved.item.hsn, saved.item.gstRate]);
  for (const p of [saved.inState, saved.out]) {
    await pool.query(`UPDATE "Party" SET "gstType" = $2, gstin = $3, "stateCode" = $4 WHERE id = $1`, [p.id, p.gstType, p.gstin, p.stateCode]);
  }
  await pool.query(`DELETE FROM "Setting" WHERE "businessId" = $1 AND key IN ('gstin', 'gstScheme', 'gstState')`, [businessId]);
  for (const s of saved.settings) await pool.query(`INSERT INTO "Setting" ("businessId", key, value) VALUES ($1, $2, $3)`, [businessId, s.key, s.value]);
});

async function sell(page: Page, client: RegExp | string, challan: string) {
  await page.goto("/outgoing");
  await page.getByRole("button", { name: "New entry" }).click();
  const dialog = page.getByRole("dialog");
  await choose(page, dialog.getByLabel("Client", { exact: true }), client);
  await choose(page, dialog.getByLabel("Item 1"), ITEM);
  await dialog.getByLabel("Quantity 1").fill("10");
  await expect(dialog.locator("[data-line-gst]").first()).toContainText("HSN 5208");
  await expect(dialog.locator("[data-line-gst]").first()).toContainText("GST 18%");
  await dialog.getByLabel(/Challan/).fill(challan);
  return dialog;
}

async function savedSale(challan: string) {
  const r = (await pool.query(`SELECT id, "invoiceNo", taxable, cgst, sgst, igst, amount, "placeOfSupply" FROM "Outgoing" WHERE "businessId" = $1 AND "challanNo" = $2`, [businessId, challan])).rows[0];
  created.push(r.id);
  return r;
}

test("a sale inside the state charges CGST and SGST and gets a tax invoice number", async ({ page, context }) => {
  const dialog = await sell(page, new RegExp(IN_STATE), "GST-E2E-1");
  await expect(dialog.locator("[data-tax-summary]")).toHaveAttribute("data-tax-summary", "cgst");
  await expect(dialog.locator("[data-cgst]")).toHaveText("₹62.10");
  await expect(dialog.locator("[data-sgst]")).toHaveText("₹62.10");
  await expect(dialog.locator("[data-total]")).toHaveText("₹814.00");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();

  const r = await savedSale("GST-E2E-1");
  expect(r.invoiceNo).toMatch(/^INV\/\d{2}-\d{2}\/\d{4}$/);
  expect(Number(r.taxable)).toBe(690);
  expect(Number(r.cgst)).toBe(62.1);
  expect(Number(r.igst)).toBe(0);
  expect(Number(r.amount)).toBe(814);
  expect(r.placeOfSupply).toBe("24");

  const print = await context.newPage();
  await print.goto(`/print/outgoing/${r.id}`);
  await expect(print.locator("[data-sheet-title]")).toHaveText("Tax invoice");
  await expect(print.locator("[data-sheet]")).toContainText(r.invoiceNo);
  await expect(print.locator("[data-print-cgst]")).toHaveText("₹62.10");
  await expect(print.locator("[data-hsn-summary]")).toContainText("5208");
  await expect(print.getByText("Rupees Eight Hundred Fourteen Only")).toBeVisible();
  await print.close();
});

test("a sale to another state charges IGST and the next invoice number", async ({ page }) => {
  const dialog = await sell(page, new RegExp(outClient), "GST-E2E-2");
  await expect(dialog.locator("[data-tax-summary]")).toHaveAttribute("data-tax-summary", "igst");
  await expect(dialog.locator("[data-igst]")).toHaveText("₹124.20");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();

  const r = await savedSale("GST-E2E-2");
  expect(Number(r.igst)).toBe(124.2);
  expect(Number(r.cgst)).toBe(0);
  expect(r.placeOfSupply).toBe("27");
  const first = (await pool.query(`SELECT "invoiceNo" FROM "Outgoing" WHERE id = $1`, [created[0]])).rows[0].invoiceNo as string;
  const seq = (no: string) => Number(no.split("/").pop());
  expect(seq(r.invoiceNo)).toBe(seq(first) + 1);
});
