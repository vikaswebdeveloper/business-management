import { expect, test } from "@playwright/test";
import { fakeIp } from "./helpers";

const DEMO = { email: "demo@gmail.com", password: "123456123456" };

test.describe("public demo account", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("the login page shows the demo login, and one click opens the demo business", async ({ page }) => {
    await page.goto("/login");
    const box = page.locator("[data-demo-login]");
    await expect(box).toContainText(DEMO.email);
    await expect(box).toContainText(DEMO.password);
    await box.getByRole("button", { name: "Log in to the demo" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.locator("aside [data-business-name]")).toHaveText("Demo Wholesale Co.");
    // a general business: no trips, and it has sample sales
    await expect(page.locator("aside nav").getByRole("link", { name: "Trips" })).toHaveCount(0);
    await page.goto("/outgoing?from=2000-01-01");
    await expect(page.locator("main")).toContainText("Gupta Electricals");
  });

  test("wrong passwords never lock the demo for everyone", async ({ browser }) => {
    // a different network address each time, so only the per-login lock could stop us
    for (let i = 0; i < 7; i++) {
      const ctx = await browser.newContext({ storageState: { cookies: [], origins: [] }, extraHTTPHeaders: { "X-Forwarded-For": fakeIp() } });
      const p = await ctx.newPage();
      await p.goto("/login");
      await p.getByLabel("Email", { exact: true }).fill(DEMO.email);
      await p.getByLabel("Password").fill("wrong-password-1");
      await p.getByRole("button", { name: "Log in", exact: true }).click();
      await expect(p.locator("p[role=alert]")).toHaveText("Wrong email or password");
      await ctx.close();
    }
    const ctx = await browser.newContext({ storageState: { cookies: [], origins: [] }, extraHTTPHeaders: { "X-Forwarded-For": fakeIp() } });
    const p = await ctx.newPage();
    await p.goto("/login");
    await p.locator("[data-demo-login]").getByRole("button", { name: "Log in to the demo" }).click();
    await expect(p).toHaveURL(/\/dashboard$/);
    await ctx.close();
  });

  test("the demo password cannot be changed", async ({ page }) => {
    await page.goto("/login");
    await page.locator("[data-demo-login]").getByRole("button", { name: "Log in to the demo" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await page.goto("/account");
    await page.getByLabel("Current password").fill(DEMO.password);
    await page.getByLabel(/^New password/).fill("Another-pass-2026");
    await page.getByLabel(/Confirm new password/).fill("Another-pass-2026");
    await page.getByRole("button", { name: /Change password/ }).click();
    await expect(page.locator("p[role=alert]")).toContainText("shared demo account");
  });
});
