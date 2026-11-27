import { expect, test } from "@playwright/test";
import { choose } from "./helpers";

test("status filter and Clear", async ({ page }) => {
  await page.goto("/outgoing?from=2000-01-01");
  await choose(page, page.getByLabel("statuses"), "Pending");
  await expect(page).toHaveURL(/status=PENDING/);
  const rows = page.locator("[data-record]");
  await expect(rows.first()).toBeVisible();
  const n = await rows.count();
  for (let i = 0; i < n; i++) await expect(rows.nth(i)).toContainText("Pending");
  await page.getByRole("button", { name: /Clear/ }).click();
  await expect(page).not.toHaveURL(/status=/);
});

test("pagination shows 50 rows and resets on filter", async ({ page }) => {
  await page.goto("/outgoing?from=2000-01-01");
  await expect(page.locator("[data-record]")).toHaveCount(50);
  await expect(page.locator("[data-pagination-summary]")).toContainText("1-50");
  await page.getByRole("link", { name: /Next/ }).click();
  await expect(page).toHaveURL(/page=2/);
  await expect(page.locator("[data-pagination-summary]")).toContainText("51-100");
  await choose(page, page.getByLabel("statuses"), "Delivered");
  await expect(page).not.toHaveURL(/page=2/);
});

test("period dropdown changes the dates", async ({ page }) => {
  await page.goto("/expenses");
  await choose(page, page.getByLabel("Period"), "This month");
  await expect(page).toHaveURL(/from=\d{4}-\d{2}-01/);
  await expect(page.getByLabel("From date")).toHaveValue(/-01$/);
});

test("payments direction filter and empty search", async ({ page }) => {
  await page.goto("/payments");
  await choose(page, page.getByLabel("directions"), "Paid");
  await expect(page).toHaveURL(/dir=OUT/);
  await expect(page.locator("[data-record]").first()).toContainText("Paid");
  await page.getByLabel("Search").fill("zzzzzzzz");
  await expect(page.getByText("No payments match.")).toBeVisible();
});

test("ledger balance filter", async ({ page }) => {
  await page.goto("/ledger");
  const before = await page.locator("tbody tr").count();
  await choose(page, page.getByLabel("balances"), "Settled");
  await expect(page).toHaveURL(/balance=settled/);
  await expect.poll(() => page.locator("tbody tr").count()).toBeLessThanOrEqual(before);
});
