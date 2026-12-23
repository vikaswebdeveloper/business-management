import { expect, test } from "@playwright/test";
import { choose, kpi, openCard, rupees } from "./helpers";

test.describe.configure({ mode: "serial" });

test("create, validate, edit, print and delete a delivery", async ({ page, context }) => {
  await page.goto("/outgoing");
  await page.getByRole("button", { name: "New entry" }).click();
  const dialog = page.getByRole("dialog");
  await choose(page, dialog.getByLabel("Client", { exact: true }), /Patel Fashion House/);

  // validation keeps what was typed
  await choose(page, dialog.getByLabel("Item 1"), "Grey Fabric");
  await dialog.getByLabel("Quantity 1").fill("0");
  await expect(dialog.getByLabel("Rate 1")).toHaveValue("69");
  await expect(dialog.getByLabel("Rate 1")).toHaveAttribute("readonly", "");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("Row 1: quantity must be more than 0");
  await expect(dialog.getByLabel("Quantity 1")).toHaveValue("0");

  // two items, live total
  await dialog.getByLabel("Quantity 1").fill("10");
  await dialog.getByRole("button", { name: "Add item" }).click();
  await choose(page, dialog.getByLabel("Item 2"), "Cotton Yarn");
  await dialog.getByLabel("Quantity 2").fill("2");
  await expect(dialog.locator("[data-total]")).toHaveText("₹1,449.00");
  await dialog.getByLabel("Vehicle number").fill("GJ-05-E2E-1");
  await dialog.getByLabel("Driver name").fill("Test Driver");
  await dialog.getByLabel(/Challan/).fill("E2E-1");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  const row = page.locator("[data-record]").filter({ hasText: "E2E-1" }).first();
  await expect(row).toContainText("₹1,449");

  // edit: remove a line and change the quantity
  await openCard(row);
  await row.locator("a[aria-label=Edit]").click();
  const edit = page.getByRole("dialog");
  await expect(edit.getByLabel("Quantity 1")).toHaveValue("10");
  await edit.getByLabel("Remove row 2").click();
  await edit.getByLabel("Quantity 1").fill("15");
  await expect(edit.locator("[data-total]")).toHaveText("₹1,087.00");
  await edit.getByRole("button", { name: "Save changes" }).click();
  await expect(edit).toBeHidden();
  await expect(page.locator("[data-record]").filter({ hasText: "E2E-1" }).first()).toContainText("₹1,087");

  // activity log shows the item change
  await page.goto("/activity?filter=changes");
  await expect(page.locator("tbody tr").first()).toContainText(/items:/i);
  await expect(page.locator("tbody tr").first()).toContainText("Edited delivery");

  // print challan
  await page.goto("/outgoing");
  const printRow = page.locator("[data-record]").filter({ hasText: "E2E-1" }).first();
  await openCard(printRow);
  const [popup] = await Promise.all([context.waitForEvent("page"), printRow.locator("a[aria-label='Print invoice']").click()]);
  await popup.waitForLoadState();
  await expect(popup.getByText("Amount in words")).toBeVisible();
  await expect(popup.getByText("Rupees One Thousand Eighty Seven Only")).toBeVisible();
  await popup.close();

  // delete
  page.once("dialog", (d) => d.accept());
  await printRow.locator("[aria-label=Delete]").click();
  await expect(page.locator("[data-record]").filter({ hasText: "E2E-1" })).toHaveCount(0);
});

test("purchase total includes freight", async ({ page }) => {
  await page.goto("/incoming");
  const before = rupees(await kpi(page, "Total cost").textContent());
  await page.getByRole("button", { name: "New entry" }).click();
  const dialog = page.getByRole("dialog");
  await choose(page, dialog.getByLabel("Supplier", { exact: true }), /Shree Ram Textiles/);
  await choose(page, dialog.getByLabel("Item 1"), "Grey Fabric");
  await dialog.getByLabel("Quantity 1").fill("10");
  await dialog.getByLabel("Freight (₹)").fill("250");
  await expect(dialog.locator("[data-total]")).toHaveText("₹691.00");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  await expect.poll(async () => rupees(await kpi(page, "Total cost").textContent())).toBe(before + 691);
});
