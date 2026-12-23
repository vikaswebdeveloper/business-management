import { expect, test } from "@playwright/test";

// The public pages read the platform owner's site settings. With nothing saved, the defaults are shown.

test.describe("site details from the platform settings", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("the footer shows the contact details and a true privacy line", async ({ page }) => {
    await page.goto("/");
    const footer = page.locator("footer").last();
    await expect(footer.locator("[data-footer-contact]")).toContainText("@");
    await expect(footer.locator("[data-footer-contact] a[href^='tel:']")).toBeVisible();
    await expect(footer).toContainText("Each business kept private");
    await expect(footer).not.toContainText("your own database");
    await expect(footer.locator("[data-footer-legal]")).toContainText("All rights reserved");
  });

  test("the navbar brand and page title use the brand name", async ({ page }) => {
    await page.goto("/about");
    const brand = (await page.locator("header [data-brand]").first().innerText()).trim();
    expect(brand.length).toBeGreaterThan(0);
    await expect(page).toHaveTitle(new RegExp(brand.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  });

  test("about and support show how to reach us", async ({ page }) => {
    await page.goto("/about");
    await expect(page.locator("[data-about-contact] a[href^='mailto:']")).toBeVisible();
    await page.goto("/support");
    await expect(page.locator("a[href^='mailto:']").first()).toBeVisible();
  });

  test("with no notice saved there is no announcement bar, and the demo and sign-up are open", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("[data-announcement]")).toHaveCount(0);
    await page.goto("/login");
    await expect(page.locator("[data-demo-login]")).toBeVisible();
    await page.goto("/signup");
    await expect(page.locator("[data-signups-closed]")).toHaveCount(0);
  });

  test("the legal page names who provides the service", async ({ page }) => {
    await page.goto("/legal");
    await expect(page.locator("[data-legal-entity]")).toContainText("is provided by");
  });
});
