import { expect, test } from "@playwright/test";
import { pool } from "./mail";

// Settings, Printing: logo, terms, signatory and UPI on invoices; paper size and rule 48 copies on the print page.
test.describe.configure({ mode: "serial" });

// a real 1 x 1 PNG
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");
const KEYS = ["logo", "signature", "invoiceTerms", "signatoryName", "printPaper", "upiId", "upiName"];

let businessId = 0;
let saleId = 0;
let saved: { key: string; value: string }[] = [];

test.beforeAll(async () => {
  businessId = (await pool.query(`SELECT "businessId" FROM "User" WHERE username = 'owner'`)).rows[0].businessId;
  saved = (await pool.query(`SELECT key, value FROM "Setting" WHERE "businessId" = $1 AND key = ANY($2)`, [businessId, KEYS])).rows;
  saleId = (await pool.query(`SELECT id FROM "Outgoing" WHERE "businessId" = $1 AND NOT cancelled AND amount > 0 ORDER BY id LIMIT 1`, [businessId])).rows[0].id;
});

test.afterAll(async () => {
  await pool.query(`DELETE FROM "Setting" WHERE "businessId" = $1 AND key = ANY($2)`, [businessId, KEYS]);
  for (const s of saved) await pool.query(`INSERT INTO "Setting" ("businessId", key, value) VALUES ($1, $2, $3)`, [businessId, s.key, s.value]);
});

test("a logo is uploaded, shown on the invoice and removed; other files are refused", async ({ page }) => {
  await page.goto("/settings/printing");
  const logo = page.locator("[data-image-upload=logo]");

  // a text file with an image name is not an image
  await logo.getByLabel("Logo file").setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: Buffer.from("not really a picture") });
  await logo.getByRole("button", { name: "Upload logo" }).click();
  await expect(logo.getByRole("alert")).toHaveText("Logo must be a PNG, JPEG or WebP image");

  await logo.getByLabel("Logo file").setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: PNG });
  await logo.getByRole("button", { name: "Upload logo" }).click();
  await expect(logo.locator("img[data-current-image=logo]")).toBeVisible();
  const row = (await pool.query(`SELECT value FROM "Setting" WHERE "businessId" = $1 AND key = 'logo'`, [businessId])).rows[0];
  expect(row.value.startsWith("data:image/png;base64,")).toBe(true);

  await page.goto(`/print/outgoing/${saleId}`);
  await expect(page.locator("img[data-print-logo]")).toBeVisible();

  await page.goto("/settings/printing");
  await page.locator("[data-image-upload=logo]").getByRole("button", { name: "Remove" }).click();
  await expect(page.locator("[data-image-upload=logo]")).toContainText("No logo yet");
});

test("terms, signatory and UPI print on the sale invoice; a wrong UPI ID is refused", async ({ page }) => {
  await page.goto("/settings/printing");
  const form = page.locator("[data-print-settings-form]");
  await form.getByLabel("UPI ID", { exact: true }).fill("not a upi id");
  await form.getByRole("button", { name: "Save printing settings" }).click();
  await expect(form.getByRole("alert")).toHaveText("UPI ID must look like name@bank");

  await form.getByLabel("Terms and conditions").fill("1. Goods once sold will not be taken back.\n2. Subject to Surat jurisdiction.");
  await form.getByLabel("Authorised signatory").fill("Ramesh Patel");
  await form.getByLabel("UPI ID", { exact: true }).fill("laxmi.trading@okhdfcbank");
  await form.getByRole("button", { name: "Save printing settings" }).click();
  await expect(form.getByRole("status")).toHaveText("Saved");

  await page.goto(`/print/outgoing/${saleId}`);
  const sheet = page.locator("[data-sheet]");
  await expect(sheet.locator("[data-print-terms]")).toContainText("Subject to Surat jurisdiction.");
  await expect(sheet.locator("[data-signatory]")).toContainText("Ramesh Patel");
  await expect(sheet.locator("[data-upi]")).toContainText("laxmi.trading@okhdfcbank");
  await expect(sheet.locator("[data-upi-link]")).toContainText("upi://pay?pa=laxmi.trading%40okhdfcbank");
  await expect(sheet.locator("[data-amount-words]")).toContainText("Rupees");
});

test("the print page switches paper size and prints three marked copies", async ({ page }) => {
  await page.goto(`/print/outgoing/${saleId}`);
  await expect(page.locator("[data-sheet]")).toHaveAttribute("data-paper", "a4");

  await page.locator("[data-paper-choices]").getByRole("link", { name: "80 mm thermal" }).click();
  await expect(page).toHaveURL(/paper=thermal/);
  await expect(page.locator("[data-sheet]")).toHaveAttribute("data-paper", "thermal");
  // still a complete tax invoice: number, HSN, total and amount in words
  await expect(page.locator("[data-thermal-lines]")).toContainText("HSN");
  await expect(page.locator("[data-print-total]")).toBeVisible();

  await page.goto(`/print/outgoing/${saleId}?paper=a5`);
  await expect(page.locator("[data-sheet]")).toHaveAttribute("data-paper", "a5");

  await page.locator("[data-copy-choices]").getByRole("link", { name: "3 copies" }).click();
  await expect(page).toHaveURL(/copies=3/);
  await expect(page.locator("[data-copy-label]")).toHaveText(["Original for recipient", "Duplicate for transporter", "Triplicate for supplier"]);
  await expect(page.locator("[data-sheet]")).toHaveCount(3);
});

test("staff cannot open the printing settings", async ({ browser }) => {
  const ctx = await browser.newContext({ storageState: "tests/e2e/.auth/staff.json" });
  const page = await ctx.newPage();
  await page.goto("/settings/printing");
  await expect(page.locator("[data-print-settings]")).toHaveCount(0);
  await ctx.close();
});
