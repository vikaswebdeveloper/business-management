import { expect, test } from "@playwright/test";
import { kpi } from "./helpers";

test("today strip, comparison badges and profit", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();
  await expect(page.getByLabel("Needs attention")).toBeVisible();
  expect(await page.getByText(/vs previous \d+ days/).count()).toBeGreaterThanOrEqual(6);
  const profit = (await kpi(page, "Net profit").textContent()) ?? "";
  expect(profit).not.toContain("-");
});

test("charts have real colors", async ({ page }) => {
  await page.goto("/dashboard");
  const line = page.locator(".recharts-line-curve").first();
  await expect(line).toBeVisible();
  const stroke = await line.evaluate((el) => getComputedStyle(el).stroke);
  expect(stroke).not.toBe("rgb(0, 0, 0)");
  expect(stroke).not.toBe("none");
  const bar = page.locator(".recharts-bar-rectangle path").first();
  await expect(bar).toBeVisible();
  const fill = await bar.evaluate((el) => getComputedStyle(el).fill);
  expect(fill).not.toBe("rgb(0, 0, 0)");
});
