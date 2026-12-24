import { expect, test } from "@playwright/test";
import { STAFF_STATE, SHOP_STATE } from "./helpers";

test.describe("short menu with tabs", () => {
  test("the owner's menu has 15 entries in 4 groups", async ({ page }) => {
    await page.goto("/dashboard");
    await expect(page.locator("aside nav a")).toHaveText(["Dashboard", "Sales", "Purchases", "Payments", "Expenses", "Returns", "Products & stock", "Trips", "Clients & suppliers", "Staff", "Profit & Loss", "Books & balance sheet", "Reports", "GST returns", "Settings"]);
  });

  for (const [from, to, entry, tab] of [
    ["/dashboard", "/summary", "Dashboard", "Daily summary"],
    ["/stock", "/prices", "Products & stock", "Price list"],
    ["/ledger", "/ageing", "Clients & suppliers", "Dues ageing"],
    ["/settings", "/activity", "Settings", "Activity log"],
  ] as const) {
    test(`${tab} is a tab of ${entry}, and the menu entry stays highlighted`, async ({ page }) => {
      await page.goto(from);
      await page.locator("[data-section-tabs]").getByRole("link", { name: tab }).click();
      await expect(page).toHaveURL(new RegExp(`${to}$`));
      await expect(page.locator("aside nav a[aria-current=page]")).toHaveText(entry);
    });
  }
});

test.describe("sales tabs", () => {
  test("Pending orders is a tab of Sales", async ({ page }) => {
    await page.goto("/outgoing");
    const tabs = page.locator("[data-section-tabs]");
    await expect(tabs.getByRole("link")).toHaveText(["All sales", "Pending orders", "Cancelled", "Quotations"]);
    await tabs.getByRole("link", { name: "Pending orders" }).click();
    await expect(page).toHaveURL(/\/outgoing\?status=PENDING$/);
    await expect(page.locator("aside nav a[aria-current=page]")).toHaveText("Sales");
  });
});

test.describe("staff menu", () => {
  test.use({ storageState: STAFF_STATE });
  test("staff see only the entry pages and stock", async ({ page }) => {
    await page.goto("/outgoing");
    await expect(page.locator("aside nav a")).toHaveText(["Sales", "Purchases", "Payments", "Expenses", "Returns", "Products & stock", "Trips"]);
  });
});

test.describe("shop business menu", () => {
  test.use({ storageState: SHOP_STATE });
  test("a shop has no Trips entry", async ({ page }) => {
    await page.goto("/dashboard");
    await expect(page.locator("aside nav a", { hasText: "Trips" })).toHaveCount(0);
  });
});

test.describe("price list on WhatsApp", () => {
  test("shares selling prices only, never purchase prices", async ({ page }) => {
    await page.goto("/prices");
    const href = (await page.locator("[data-share-prices]").getAttribute("href")) ?? "";
    expect(href).toMatch(/^https:\/\/wa\.me\/\?text=/);
    const text = decodeURIComponent(href.split("text=")[1]);
    expect(text).toContain("*Shree Laxmi Trading Co.*");
    expect(text).toContain("Price list");
    // every selling price on the page is in the message, and no purchase price is
    const rows = page.locator("tbody tr");
    const n = await rows.count();
    expect(n).toBeGreaterThan(0);
    for (let i = 0; i < n; i++) {
      const cells = rows.nth(i).locator("td");
      const name = (await cells.nth(0).innerText()).trim();
      const sell = (await cells.nth(4).innerText()).trim();
      const buy = (await cells.nth(5).innerText()).trim();
      expect(text).toContain(`${name}: ${sell}`);
      if (buy !== sell) expect(text).not.toContain(buy);
    }
  });
});
