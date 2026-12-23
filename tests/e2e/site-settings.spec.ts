import { expect, test, type Browser, type Page } from "@playwright/test";
import { ADMIN_STATE, OWNER_STATE, PLATFORM_STATE } from "./helpers";
import { pool } from "./mail";

// The platform owner sets the website details on Platform > Site settings. Values are put back through the form
// (not only in the database) so the cached copy the website uses is refreshed too.

async function asPlatform(browser: Browser) {
  const ctx = await browser.newContext({ storageState: PLATFORM_STATE });
  return { ctx, page: await ctx.newPage() };
}

async function save(page: Page, section: string, fill: (form: ReturnType<Page["locator"]>) => Promise<void>) {
  await page.goto("/platform/settings");
  const form = page.locator(`[data-site-form="${section}"]`);
  await fill(form);
  await form.getByRole("button", { name: "Save" }).click();
  await expect(form.getByRole("status")).toContainText("Saved");
}

test.describe("site settings", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("the page shows every section and its fields", async ({ browser }) => {
    const { ctx, page } = await asPlatform(browser);
    await page.goto("/platform/settings");
    await expect(page.getByRole("heading", { name: "Site settings" }).first()).toBeVisible();
    for (const s of ["brand", "contact", "about", "social", "website"]) await expect(page.locator(`[data-site-form="${s}"]`)).toBeVisible();
    for (const l of ["Brand name", "Support email", "Phone", "WhatsApp number", "About text", "Instagram", "Announcement", "Allow new sign-ups", "Demo account"]) {
      await expect(page.getByLabel(l, { exact: true })).toBeVisible();
    }
    await ctx.close();
  });

  test("a saved phone number shows in the footer straight away", async ({ browser }) => {
    const { ctx, page } = await asPlatform(browser);
    const phone = "+91 90000 12345";
    try {
      await save(page, "contact", (f) => f.getByLabel("Phone", { exact: true }).fill(phone));
      await page.goto("/");
      await expect(page.locator("footer")).toContainText(phone);
    } finally {
      await save(page, "contact", (f) => f.getByLabel("Phone", { exact: true }).fill(""));
      await pool.query(`DELETE FROM "SiteSetting" WHERE key = 'phone'`);
      await ctx.close();
    }
  });

  test("wrong values are refused with a clear message", async ({ browser }) => {
    const { ctx, page } = await asPlatform(browser);
    await page.goto("/platform/settings");
    const form = page.locator('[data-site-form="social"]');
    await form.getByLabel("Instagram", { exact: true }).fill("http://instagram.com/x");
    await form.getByRole("button", { name: "Save" }).click();
    await expect(form.locator("p[role=alert]")).toContainText("https://");
    const n = (await pool.query(`SELECT count(*)::int AS n FROM "SiteSetting" WHERE key = 'instagram'`)).rows[0].n;
    expect(n).toBe(0);
    await ctx.close();
  });

  test("closing sign-ups replaces the sign-up form", async ({ browser }) => {
    const { ctx, page: admin } = await asPlatform(browser);
    const visitor = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    try {
      await save(admin, "website", (f) => f.getByLabel("Allow new sign-ups", { exact: true }).uncheck());
      const page = await visitor.newPage();
      await page.goto("/signup");
      await expect(page.locator("[data-signups-closed]")).toContainText("Sign-ups are closed at the moment");
      await expect(page.getByRole("button", { name: "Create account" })).toHaveCount(0);
    } finally {
      await save(admin, "website", (f) => f.getByLabel("Allow new sign-ups", { exact: true }).check());
      await ctx.close();
      await visitor.close();
    }
  });

  test("switching the demo off refuses the demo login", async ({ browser, page }) => {
    const { ctx, page: admin } = await asPlatform(browser);
    try {
      await save(admin, "website", (f) => f.getByLabel("Demo account", { exact: true }).uncheck());
      await page.goto("/login");
      await page.getByLabel("Email", { exact: true }).fill("demo@gmail.com");
      await page.getByLabel("Password", { exact: true }).fill("123456123456");
      await page.getByRole("button", { name: "Log in", exact: true }).click();
      await expect(page.getByText("The demo account is switched off.")).toBeVisible();
    } finally {
      await save(admin, "website", (f) => f.getByLabel("Demo account", { exact: true }).check());
      await ctx.close();
    }
  });

  for (const [who, state] of [
    ["an administrator", ADMIN_STATE],
    ["a business owner", OWNER_STATE],
  ] as const) {
    test(`${who} cannot open site settings`, async ({ browser }) => {
      const ctx = await browser.newContext({ storageState: state });
      const page = await ctx.newPage();
      await page.goto("/platform/settings");
      await expect(page).not.toHaveURL(/\/platform\/settings/);
      await ctx.close();
    });
  }
});
