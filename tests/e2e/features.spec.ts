import { expect, test, type Page } from "@playwright/test";
import { STAFF_STATE, choose, kpi, openCard, rupees } from "./helpers";

test.describe.configure({ mode: "serial" });

async function stockOf(page: Page, item: string) {
  await page.goto("/stock");
  const cell = page.locator("tbody tr").filter({ hasText: item }).first().locator("td").nth(4);
  return rupees(await cell.textContent());
}

test("404 pages", async ({ page }) => {
  await page.goto("/does-not-exist");
  await expect(page.getByText("Page not found")).toBeVisible();
  await page.goto("/ledger/999999");
  await expect(page.getByText("Page not found")).toBeVisible();
});

test("client return raises stock and lowers the balance", async ({ page }) => {
  const stockBefore = await stockOf(page, "Packing Cartons");
  await page.goto("/ledger");
  const balCell = () => page.locator("tbody tr").filter({ hasText: "Patel Fashion House" }).first().locator("td").nth(6);
  const balBefore = rupees(await balCell().textContent());

  await page.goto("/returns");
  await page.getByRole("button", { name: "Client return" }).click();
  const dialog = page.getByRole("dialog");
  await choose(page, dialog.getByLabel("Client", { exact: true }), /Patel Fashion House/);
  await choose(page, dialog.getByLabel("Item 1"), "Packing Cartons");
  await dialog.getByLabel("Quantity 1").fill("10");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();

  expect(await stockOf(page, "Packing Cartons")).toBe(stockBefore + 10);
  await page.goto("/ledger");
  expect(rupees(await balCell().textContent())).toBe(balBefore - 684); // 10 cartons at ₹58 plus 18% GST, rounded
});

test("damage adjustment lowers stock", async ({ page }) => {
  const before = await stockOf(page, "Packing Cartons");
  await page.goto("/returns?tab=adjustments");
  await page.getByRole("button", { name: "Adjustment" }).click();
  const dialog = page.getByRole("dialog");
  await choose(page, dialog.getByLabel("Item"), /Packing Cartons/);
  await dialog.getByLabel("Quantity").fill("7");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  expect(await stockOf(page, "Packing Cartons")).toBe(before - 7);
});

test("a bounced cheque stops counting", async ({ page }) => {
  await page.goto("/payments?cheque=PENDING&from=2000-01-01");
  const pending = kpi(page, "Cheques not cleared");
  const before = rupees(await pending.textContent());
  expect(before).toBeGreaterThan(0);
  const rows = await page.locator("[data-record]").count();
  page.on("dialog", (d) => d.accept());
  await expect
    .poll(async () => {
      const card = page.locator("[data-record]").first();
      await openCard(card).catch(() => {});
      await card
        .locator("[aria-label='Mark cheque bounced']")
        .click({ timeout: 2000 })
        .catch(() => {});
      return page.locator("[data-record]").count();
    })
    .toBeLessThan(rows);
  expect(rupees(await pending.textContent())).toBeLessThan(before);
});

test("ageing total equals the ledger", async ({ page }) => {
  await page.goto("/ageing");
  const ageing = rupees(await page.getByTestId("ageing-total").textContent());
  await page.goto("/ledger");
  const ledger = rupees(await kpi(page, "Pending from clients").textContent());
  expect(ageing).toBe(ledger);
});

test("whatsapp reminder link", async ({ page }) => {
  await page.goto("/ledger");
  const href = (await page.locator("a[data-wa]").first().getAttribute("href")) ?? "";
  expect(href).toMatch(/^https:\/\/wa\.me\/91\d{10}\?text=/);
  expect(decodeURIComponent(href)).toContain("gentle reminder");
});

test.describe("staff", () => {
  test.use({ storageState: STAFF_STATE });
  test("can use returns but not clear cheques or see ageing", async ({ page }) => {
    await page.goto("/returns");
    await expect(page.getByRole("button", { name: "Client return" })).toBeVisible();
    await page.goto("/payments?cheque=PENDING&from=2000-01-01");
    await expect(page.locator("[aria-label='Mark cheque bounced']")).toHaveCount(0);
    await page.goto("/ageing");
    await expect(page).toHaveURL(/\/outgoing/);
  });
});

test.describe("price list and routes", () => {
  test("the price list shows every active product with fixed prices", async ({ page }) => {
    await page.goto("/prices");
    await expect(page.getByRole("heading", { name: "Price list" })).toBeVisible();
    const row = page.locator("tbody tr").filter({ hasText: "Grey Fabric" });
    await expect(row).toContainText("₹69.00");
    await expect(row).toContainText("₹42.00");
    await expect(page.getByRole("link", { name: "Edit prices" })).toBeVisible();
  });

  test("staff can see the price list but not edit it", async ({ browser }) => {
    const ctx = await browser.newContext({ storageState: STAFF_STATE });
    const page = await ctx.newPage();
    await page.goto("/prices");
    await expect(page.locator("tbody tr").first()).toBeVisible();
    await expect(page.getByRole("link", { name: "Edit prices" })).toHaveCount(0);
    await ctx.close();
  });

  test("routes and places are built from the trips", async ({ page }) => {
    await page.goto("/routes?from=2000-01-01");
    await expect(page.getByRole("heading", { name: "Trips" })).toBeVisible();
    await expect(page.locator("tbody tr").first()).toContainText("→");
    const trips = rupees(await kpi(page, "Trips").textContent());
    expect(trips).toBeGreaterThan(100);
    await expect(page.getByText("Surat").first()).toBeVisible();
  });
});
