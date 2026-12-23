import { expect, test } from "@playwright/test";
import { OWNER_STATE, loginAs } from "./helpers";

test.describe("logins are email addresses", () => {
  test("the admin gives a person a login for one business, and it opens only that business", async ({ browser }) => {
    const { ctx, page } = await loginAs(browser, "admin", "admin@1234");
    const card = page.locator("[data-business-card]").filter({ hasText: "Sai Kirana Store" });
    await card.getByRole("button", { name: "Manage logins" }).click();
    await expect(page).toHaveURL(/\/settings\?tab=users$/);
    await expect(page.locator("aside [data-business-name]")).toHaveText("Sai Kirana Store");

    const email = `helper${Date.now()}@example.com`;
    await page.getByRole("button", { name: "New login" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Full name").fill("Shop Helper");
    await dialog.getByLabel("Email").fill("helper"); // not an email
    await dialog.getByLabel("Password").fill("Helper-pass-2026");
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(dialog.getByRole("alert")).toContainText("valid email");
    await dialog.getByLabel("Email").fill(email.toUpperCase()); // stored in small letters
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.locator("tbody td[data-login]").filter({ hasText: email })).toHaveCount(1);
    await ctx.close();

    // the new login works with its email, lands in that business and cannot switch to another
    const helper = await loginAs(browser, email, "Helper-pass-2026");
    await expect(helper.page).toHaveURL(/\/outgoing$/);
    await expect(helper.page.locator("aside [data-business-name]")).toHaveText("Sai Kirana Store");
    await expect(helper.page.getByLabel("Switch business")).toHaveCount(0);
    await helper.page.goto("/businesses");
    await expect(helper.page).not.toHaveURL(/\/businesses$/);
    await helper.ctx.close();
  });

  test("only the administrator can switch between businesses", async ({ browser }) => {
    const admin = await loginAs(browser, "admin", "admin@1234");
    await admin.page.locator("[data-business-card]").filter({ hasText: "Sai Kirana Store" }).getByRole("button", { name: /Open/ }).click();
    await expect(admin.page.locator("aside").getByLabel("Switch business")).toBeVisible();
    await admin.ctx.close();

    const owner = await loginAs(browser, "owner", "owner@1234");
    await expect(owner.page.getByLabel("Switch business")).toHaveCount(0);
    await owner.page.goto("/businesses");
    await expect(owner.page).toHaveURL(/\/dashboard$/);
    await owner.ctx.close();
  });
});

test.describe("everyday comfort", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("a password can be shown and hidden again", async ({ page }) => {
    await page.goto("/login");
    const box = page.locator("#password");
    await box.fill("secret-123");
    await expect(box).toHaveAttribute("type", "password");
    await page.getByRole("button", { name: "Show" }).click();
    await expect(box).toHaveAttribute("type", "text");
    await page.getByRole("button", { name: "Hide" }).click();
    await expect(box).toHaveAttribute("type", "password");
  });

  test("links and buttons show the hand cursor", async ({ page }) => {
    await page.goto("/login");
    const cursor = (l: import("@playwright/test").Locator) => l.evaluate((e) => getComputedStyle(e).cursor);
    expect(await cursor(page.getByRole("button", { name: "Log in", exact: true }))).toBe("pointer");
    expect(await cursor(page.getByRole("button", { name: "Show" }))).toBe("pointer");
    expect(await cursor(page.getByRole("link", { name: "Forgot password?" }))).toBe("pointer");
  });
});

test.describe("installing the app", () => {
  test("My account explains how to install it on every kind of device", async ({ page }) => {
    await page.goto("/account");
    const guide = page.locator("[data-install-guide]");
    await expect(guide).toContainText("Android phone");
    await expect(guide).toContainText("iPhone or iPad");
    await expect(guide).toContainText("Add to Home Screen");
  });

  test("on an iPhone the menu offers install help, since Safari has no install button", async ({ browser }) => {
    const ctx = await browser.newContext({
      storageState: OWNER_STATE,
      userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
      viewport: { width: 1280, height: 800 },
    });
    const page = await ctx.newPage();
    await page.goto("/dashboard");
    const button = page.locator("aside [data-install-app]");
    await expect(button).toBeVisible();
    await button.click();
    await expect(page.locator("aside").getByText("Add to Home Screen")).toBeVisible();
    await ctx.close();
  });

  test("the app manifest is ready for installing", async ({ request }) => {
    const res = await request.get("/manifest.webmanifest");
    expect(res.status()).toBe(200);
    const m = await res.json();
    expect(m.display).toBe("standalone");
    expect(m.icons.map((i: { sizes: string }) => i.sizes)).toEqual(expect.arrayContaining(["192x192", "512x512"]));
    expect((await request.get("/sw.js")).status()).toBe(200);
  });
});

test.describe("platform owner", () => {
  test("sees every email the service sent, without the message itself", async ({ browser }) => {
    const { ctx, page } = await loginAs(browser, "platform", "platform@1234");
    await page.goto("/platform/emails");
    await expect(page.getByRole("heading", { name: "Emails" })).toBeVisible();
    const log = page.locator("[data-email-log]");
    await expect(log.locator("tbody tr").first()).toBeVisible();
    await expect(log).not.toContainText("token="); // one-time links are never stored or shown
    await ctx.close();
  });
});

test("the weekly demo refresh refuses anyone without the secret", async ({ request }) => {
  expect((await request.get("/api/cron/reset-demo")).status()).toBe(401);
  expect((await request.get("/api/cron/reset-demo", { headers: { Authorization: "Bearer guess" } })).status()).toBe(401);
});
