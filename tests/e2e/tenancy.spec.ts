import ExcelJS from "exceljs";
import { expect, test } from "@playwright/test";
import { SHOP_STATE, choose, loginAs } from "./helpers";

// The shop owner works in a different business from the transport owner. Nothing may leak across.
test.describe("a shop business is kept apart from the transport business", () => {
  test.use({ storageState: SHOP_STATE });

  test("sees only its own name, clients and entries", async ({ page }) => {
    await page.goto("/outgoing?from=2000-01-01");
    await expect(page.locator("[data-business-name]").first()).toHaveText("Sai Kirana Store");
    const text = await page.locator("main").innerText();
    expect(text).not.toContain("Patel Fashion House");
    expect(text).not.toContain("Krishna Saree Center");
    await expect(page.locator("[data-record]").first()).toBeVisible();
    await page.goto("/stock");
    await expect(page.locator("tbody")).toContainText("Basmati Rice");
    await expect(page.locator("tbody")).not.toContainText("Grey Fabric");
  });

  test("another business's records cannot be opened by guessing ids", async ({ page, browser }) => {
    // ids that really exist in the transport business
    const { ctx, page: owner } = await loginAs(browser, "owner", "owner@1234");
    await owner.goto("/ledger");
    const partyHref = (await owner.locator("tbody a[href^='/ledger/']").first().getAttribute("href")) ?? "";
    const partyId = partyHref.split("/").pop()!;
    await owner.goto("/settings?tab=users");
    const userHref = (await owner.locator("a[aria-label=Edit]").first().getAttribute("href")) ?? "";
    await ctx.close();

    for (const p of [`/ledger/${partyId}`, `/print/statement/${partyId}`, `/print/outgoing/1`, `/print/incoming/1`]) {
      await page.goto(p);
      await expect(page.getByRole("heading", { name: "Page not found" }), p).toBeVisible();
    }
    expect((await page.request.get(`/export/statement?id=${partyId}`)).status()).toBe(404);

    await page.goto(`/outgoing?party=${partyId}&from=2000-01-01`);
    await expect(page.getByText("No sales match.")).toBeVisible();
    await page.goto("/outgoing?edit=1");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.goto(`/settings${userHref.replace(/^.*?\?/, "?")}`);
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });

  test("the logins list only shows this business's own logins", async ({ page }) => {
    await page.goto("/settings?tab=users");
    const names = (await page.locator("tbody td[data-login]").allTextContents()).map((n) => n.trim()).sort();
    // the shop's own logins (other tests may add more), and never the transport business's
    expect(names).toEqual(expect.arrayContaining(["shopowner", "shopstaff"]));
    expect(names).not.toContain("owner");
    expect(names).not.toContain("staff");
  });

  test("an Excel export contains only this business's data", async ({ page }) => {
    const res = await page.request.get("/export/outgoing?from=2000-01-01");
    expect(res.status()).toBe(200);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load((await res.body()) as unknown as ArrayBuffer);
    const names = new Set<string>();
    wb.getWorksheet("Sales")!.eachRow((row, n) => {
      if (n > 3) names.add(String(row.getCell(3).value));
    });
    expect([...names].some((x) => /Patel|Krishna Saree/.test(x))).toBe(false);
    expect([...names].some((x) => /Ambika|Krishna Kirana|Jalaram/.test(x))).toBe(true);
  });

  test("transport-only features are hidden for a shop", async ({ page }) => {
    await page.goto("/outgoing");
    await expect(page.locator("aside nav").getByRole("link", { name: "Trips" })).toHaveCount(0);
    await page.getByRole("button", { name: "New entry" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByLabel("Item 1")).toBeVisible();
    await expect(dialog.getByLabel("Vehicle number")).toHaveCount(0);
    await expect(dialog.getByLabel("Driver name")).toHaveCount(0);
    await page.keyboard.press("Escape");
    await page.goto("/routes");
    await expect(page).toHaveURL(/\/dashboard$/);
    await page.goto("/settings?tab=lists");
    await expect(page.getByText("Places (from / to)")).toHaveCount(0);
    await expect(page.getByText("Payment modes")).toBeVisible();
  });

  test("a business login cannot open the admin or platform pages", async ({ page }) => {
    for (const p of ["/businesses", "/platform"]) {
      await page.goto(p);
      await expect(page, p).toHaveURL(/\/dashboard$/);
    }
  });

  test("what the shop enters never shows up in the other business", async ({ page, browser }) => {
    const note = `ISO-${Date.now()}`;
    await page.goto("/expenses");
    await page.getByRole("button", { name: "New entry" }).click();
    const dialog = page.getByRole("dialog");
    await choose(page, dialog.getByLabel("Category"), /Miscellaneous/);
    await dialog.getByLabel("Amount (₹)").fill("123");
    await dialog.getByLabel("Paid to").fill(note);
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(dialog).toBeHidden();
    await page.goto(`/expenses?q=${note}`);
    await expect(page.locator("[data-record]")).toHaveCount(1);

    const { ctx, page: owner } = await loginAs(browser, "owner", "owner@1234");
    await owner.goto(`/expenses?q=${note}&from=2000-01-01`);
    await expect(owner.getByText("No expenses match.")).toBeVisible();
    await owner.goto("/activity");
    expect(await owner.locator("main").innerText()).not.toContain(note);
    await ctx.close();
  });
});

test.describe("staff of a business", () => {
  test("cannot open the admin or platform pages", async ({ browser }) => {
    const { ctx, page } = await loginAs(browser, "staff", "staff@1234");
    for (const p of ["/businesses", "/platform"]) {
      await page.goto(p);
      await expect(page, p).toHaveURL(/\/outgoing$/);
    }
    await ctx.close();
  });
});
