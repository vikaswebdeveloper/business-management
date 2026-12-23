import { expect, test } from "@playwright/test";
import { choose } from "./helpers";
import { pool } from "./mail";

// GST details on products and parties, and adding a new product from inside a sale.

test.describe.configure({ mode: "serial" });

test("a product saved with its HSN code and GST rate shows them in the list", async ({ page }) => {
  const name = `GST Test Item ${Date.now()}`;
  try {
    await page.goto("/settings?tab=items");
    await page.getByRole("button", { name: "Item", exact: true }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Item name").fill(name);
    await dialog.getByLabel("Selling price (₹)").fill("100");
    await dialog.getByLabel("HSN / SAC code").fill("8539");
    await choose(page, dialog.getByLabel("GST rate"), "12%");
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(dialog).toBeHidden();
    const row = (await pool.query(`SELECT hsn, "gstRate"::float::text AS rate FROM "Item" WHERE name = $1`, [name])).rows[0];
    expect(row).toEqual({ hsn: "8539", rate: "12" });
  } finally {
    await pool.query(`DELETE FROM "AuditLog" WHERE entity = 'item' AND "entityId" IN (SELECT id FROM "Item" WHERE name = $1)`, [name]);
    await pool.query(`DELETE FROM "Item" WHERE name = $1`, [name]);
  }
});

test("a wrong HSN code is refused", async ({ page }) => {
  await page.goto("/settings?tab=items");
  await page.getByRole("button", { name: "Item", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Item name").fill(`Bad HSN ${Date.now()}`);
  await dialog.getByLabel("HSN / SAC code").fill("12");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog.locator("p[role=alert]")).toContainText("HSN");
});

test("an invalid GSTIN is flagged and refused; a valid one fills in the state", async ({ page }) => {
  await page.goto("/settings?tab=clients");
  await page.getByRole("button", { name: "Client", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name").first().fill(`GST Client ${Date.now()}`);
  const gstin = dialog.getByLabel("GSTIN");
  await gstin.fill("27AAPFU0939F1ZA");
  await expect(dialog.locator('[data-gstin-check="bad"]')).toBeVisible();
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog.locator("p[role=alert]")).toContainText("GSTIN");

  await gstin.fill("27AAPFU0939F1ZV");
  await expect(dialog.locator('[data-gstin-check="ok"]')).toBeVisible();
  await expect(dialog.getByLabel("State")).toContainText("Maharashtra");
  await dialog.getByRole("button", { name: "Cancel" }).click();
});

test("the clients list shows each client's GSTIN", async ({ page }) => {
  await page.goto("/settings?tab=clients");
  await expect(page.locator("td[data-gstin]").first()).toBeVisible();
  await expect(page.locator("td[data-gstin]").filter({ hasText: /^24[0-9A-Z]{13}$/ }).first()).toBeVisible();
});

test("a new product can be added from inside a sale and is picked at once", async ({ page }) => {
  const name = `Quick Item ${Date.now()}`;
  try {
    await page.goto("/outgoing");
    await page.getByRole("button", { name: "New entry" }).click();
    const entry = page.getByRole("dialog").first();
    await choose(page, entry.getByLabel("Client", { exact: true }), /Patel Fashion House/);
    await choose(page, entry.getByLabel("Item 1"), "+ Add new product");
    const quick = page.locator("[data-quick-add]");
    await expect(quick).toBeVisible();
    await quick.getByLabel("Product name").fill(name);
    await quick.getByLabel("Selling price (₹)").fill("250");
    await quick.getByLabel("HSN / SAC code").fill("8536");
    await quick.getByRole("button", { name: "Save and use" }).click();
    await expect(quick).toBeHidden();
    // the sale form is still open, with the client kept and the new product picked
    await expect(entry.getByLabel("Client", { exact: true })).toContainText("Patel Fashion House");
    await expect(entry.getByLabel("Item 1")).toContainText(name);
    await expect(entry.getByLabel("Rate 1")).toHaveValue("250");
    await entry.getByRole("button", { name: "Cancel" }).click();
  } finally {
    await pool.query(`DELETE FROM "AuditLog" WHERE entity = 'item' AND "entityId" IN (SELECT id FROM "Item" WHERE name = $1)`, [name]);
    await pool.query(`DELETE FROM "Item" WHERE name = $1`, [name]);
  }
});

test("staff do not see the add-new options", async ({ browser }) => {
  const ctx = await browser.newContext({ storageState: "tests/e2e/.auth/staff.json" });
  const page = await ctx.newPage();
  await page.goto("/outgoing");
  await page.getByRole("button", { name: "New entry" }).click();
  const entry = page.getByRole("dialog");
  await entry.getByLabel("Item 1").click();
  await expect(page.getByRole("option").first()).toBeVisible();
  await expect(page.getByRole("option", { name: "+ Add new product" })).toHaveCount(0);
  await ctx.close();
});
