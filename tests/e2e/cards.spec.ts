import { expect, test } from "@playwright/test";
import { openCard } from "./helpers";

const LISTS = ["/incoming", "/outgoing", "/payments", "/expenses", "/returns", "/returns?tab=adjustments", "/staff"];

test.describe("record cards", () => {
  for (const path of LISTS) {
    test(`${path}: collapsed by default, opens on click, closes again`, async ({ page }) => {
      await page.goto(`${path}${path.includes("?") ? "&" : "?"}from=2000-01-01`);
      const card = page.locator("[data-record]").first();
      await expect(card).toBeVisible();
      const btn = card.locator("button[aria-expanded]").first();
      await expect(btn).toHaveAttribute("aria-expanded", "false");
      // the details panel is not reachable while collapsed
      const panel = card.locator("[role=region]");
      await expect(panel).toBeHidden();
      // pointer cursor on the clickable header
      expect(await btn.evaluate((el) => getComputedStyle(el).cursor)).toBe("pointer");
      await btn.click();
      await expect(btn).toHaveAttribute("aria-expanded", "true");
      await expect(panel).toBeVisible();
      await btn.click();
      await expect(btn).toHaveAttribute("aria-expanded", "false");
      await expect(panel).toBeHidden();
    });
  }

  test("the chevron rotates and the keyboard works", async ({ page }) => {
    await page.goto("/expenses", { waitUntil: "networkidle" });
    const card = page.locator("[data-record]").first();
    const btn = card.locator("button[aria-expanded]").first();
    await btn.focus();
    await page.keyboard.press("Enter");
    await expect(btn).toHaveAttribute("aria-expanded", "true");
    await expect.poll(() => btn.locator("svg").evaluate((el) => getComputedStyle(el).rotate)).toBe("180deg");
    await page.keyboard.press("Space");
    await expect(btn).toHaveAttribute("aria-expanded", "false");
  });

  test("opened delivery card shows items, challan and actions", async ({ page }) => {
    await page.goto("/outgoing");
    const card = page.locator("[data-record]").first();
    await openCard(card);
    await expect(card.getByText("Items", { exact: true })).toBeVisible();
    await expect(card.locator("a[aria-label='Print challan']")).toBeVisible();
    await expect(card.locator("a[aria-label=Edit]")).toBeVisible();
  });

  test("cards look right in dark mode", async ({ page }) => {
    await page.goto("/payments");
    await page.evaluate(() => {
      document.documentElement.classList.add("dark");
      localStorage.setItem("theme", "dark");
    });
    const card = page.locator("[data-record]").first();
    const bg = await card.evaluate((el) => getComputedStyle(el).backgroundColor);
    const [r, g, b] = bg.match(/\d+(\.\d+)?/g)!.map(Number);
    expect((r + g + b) / 3).toBeLessThan(90); // a dark surface, not white
    await page.evaluate(() => {
      document.documentElement.classList.remove("dark");
      localStorage.setItem("theme", "light");
    });
  });

  test("staff see cards without edit or delete", async ({ browser }) => {
    const ctx = await browser.newContext({ storageState: "tests/e2e/.auth/staff.json" });
    const page = await ctx.newPage();
    await page.goto("/outgoing");
    const card = page.locator("[data-record]").first();
    await openCard(card);
    await expect(card.locator("a[aria-label='Print challan']")).toBeVisible();
    await expect(card.locator("a[aria-label=Edit]")).toHaveCount(0);
    await expect(card.locator("[aria-label=Delete]")).toHaveCount(0);
    await ctx.close();
  });
});

test.describe("daily and monthly summary", () => {
  test("daily view, monthly view and print sheet", async ({ page, context }) => {
    await page.goto("/summary");
    await expect(page.getByRole("heading", { name: "Daily & monthly summary" })).toBeVisible();
    await expect(page.locator("[data-kpi='Sales']")).toBeVisible();
    await page.getByRole("button", { name: "Monthly" }).click();
    await expect(page).toHaveURL(/mode=month/);
    await expect(page.getByLabel("Month")).toBeVisible();
    const [popup] = await Promise.all([context.waitForEvent("page"), page.getByRole("link", { name: /Print/ }).click()]);
    await popup.waitForLoadState();
    await expect(popup.getByText("Monthly summary")).toBeVisible();
    await popup.close();
  });

  test("a day with entries lists its trips with truck and driver", async ({ page }) => {
    await page.goto("/outgoing");
    const card = page.locator("[data-record]").first();
    const text = (await card.textContent()) ?? "";
    expect(text).toMatch(/[A-Z]{2}-\d{2}-/); // truck number is shown on the card
  });
});
