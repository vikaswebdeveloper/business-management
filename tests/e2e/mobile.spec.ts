import { expect, test } from "@playwright/test";
import { choose } from "./helpers";

test("menu opens and navigates", async ({ page }) => {
  await page.goto("/stock");
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.getByRole("dialog").getByRole("link", { name: "Payments" }).click();
  await expect(page).toHaveURL(/\/payments/);
});

test("no page scrolls sideways", async ({ page }) => {
  for (const p of ["/", "/features", "/getting-started", "/help", "/whats-new", "/security", "/support", "/about", "/privacy", "/legal", "/login", "/prices", "/routes", "/dashboard", "/incoming", "/outgoing", "/stock", "/payments", "/returns", "/ledger", "/ageing", "/expenses", "/staff", "/profit-loss", "/activity", "/settings", "/account"]) {
    await page.goto(p, { waitUntil: "networkidle" });
    const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(over, p).toBeLessThanOrEqual(0);
  }
});

test("multi-item dialog fits the screen", async ({ page }) => {
  await page.goto("/outgoing");
  await page.getByRole("button", { name: "New entry" }).click();
  const dialog = page.getByRole("dialog");
  await choose(page, dialog.getByLabel("Item 1"), "Grey Fabric");
  const box = (await dialog.boundingBox())!;
  const vp = page.viewportSize()!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(vp.width + 1);
  const over = await dialog.evaluate((el) => el.scrollWidth - el.clientWidth);
  expect(over).toBeLessThanOrEqual(1);
});
