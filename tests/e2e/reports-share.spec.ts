import { expect, test, type Page } from "@playwright/test";
import { pool } from "./mail";

// Sharing invoices on WhatsApp (a signed public link) and the Tally-style reports.
test.describe.configure({ mode: "serial" });

/** The public invoice path (/i/<token>) inside the WhatsApp message of the first shared sale on the page. */
async function sharedPath(page: Page): Promise<string> {
  const href = (await page.locator("a[data-share-invoice]").first().getAttribute("href")) ?? "";
  expect(href).toMatch(/^https:\/\/wa\.me\/(\d+)?\?text=/);
  const text = decodeURIComponent(href.split("text=")[1]);
  expect(text).toContain("please find invoice");
  const link = /https?:\/\/\S+\/i\/[A-Za-z0-9_-]+/.exec(text)?.[0];
  expect(link, "the message carries the invoice link").toBeTruthy();
  return new URL(link!).pathname;
}

test.describe("share an invoice on WhatsApp", () => {
  let path = "";
  let businessId = 0;

  test.afterAll(async () => {
    if (businessId) await pool.query(`DELETE FROM "Setting" WHERE "businessId" = $1 AND key = 'shareLinks'`, [businessId]);
  });

  test("each sale has a WhatsApp button with a link to the invoice", async ({ page }) => {
    await page.goto("/outgoing");
    path = await sharedPath(page);
    businessId = Number(path.split("/")[2].split("-")[0]);
    expect(businessId).toBeGreaterThan(0);
  });

  test("the link opens the invoice without a login, and nothing else", async ({ browser }) => {
    const ctx = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const page = await ctx.newPage();
    const res = await page.goto(path);
    expect(res?.status()).toBe(200);
    await expect(page.getByText(/Tax invoice|Bill of supply/).first()).toBeVisible();
    await expect(page.locator("aside nav")).toHaveCount(0);
    // the page asks search engines not to index it
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    // a changed token is refused
    const [, , token] = path.split("/");
    const [b, o, sig] = [token.split("-")[0], token.split("-")[1], token.split("-").slice(2).join("-")];
    const other = await page.goto(`/i/${b}-${Number(o) + 1}-${sig}`);
    expect(other?.status()).toBe(404);
    // the app itself still needs a login
    await page.goto("/outgoing");
    await expect(page).toHaveURL(/\/login/);
    await ctx.close();
  });

  test("turning sharing links off stops the link", async ({ page, browser }) => {
    await page.goto("/settings");
    const box = page.locator("[data-share-links] input[type=checkbox]");
    await expect(box).toBeChecked();
    await box.uncheck();
    await expect.poll(async () => (await pool.query(`SELECT value FROM "Setting" WHERE "businessId" = $1 AND key = 'shareLinks'`, [businessId])).rows[0]?.value).toBe("false");
    const ctx = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    // the page streams, so a link that is switched off shows the not-found page (a forged token gets a real 404 earlier)
    const off = await ctx.newPage();
    await off.goto(path);
    await expect(off.getByRole("heading", { name: "Page not found" })).toBeVisible();
    await expect(off.getByText(/Tax invoice|Bill of supply/)).toHaveCount(0);
    await ctx.close();
    // the message is still offered, just without the link
    await page.goto("/outgoing");
    const href = (await page.locator("a[data-share-invoice]").first().getAttribute("href")) ?? "";
    expect(decodeURIComponent(href)).not.toContain("/i/");
    await page.goto("/settings");
    await page.locator("[data-share-links] input[type=checkbox]").check();
    await expect.poll(async () => (await pool.query(`SELECT value FROM "Setting" WHERE "businessId" = $1 AND key = 'shareLinks'`, [businessId])).rows[0]?.value).toBe("true");
  });

  test("the payment reminder names the oldest unpaid bill", async ({ page }) => {
    await page.goto("/reports/outstanding");
    const wa = page.locator("a[data-wa]").first();
    await expect(wa).toBeVisible();
    const text = decodeURIComponent((await wa.getAttribute("href")) ?? "");
    expect(text).toContain("gentle reminder");
    expect(text).toContain("The oldest unpaid bill is dated");
  });
});

test.describe("reports", () => {
  test("the reports page lists every report", async ({ page }) => {
    await page.goto("/reports");
    await expect(page.locator("[data-report]")).toHaveCount(6);
    await page.locator('[data-report="day-book"]').click();
    await expect(page).toHaveURL(/\/reports\/day-book/);
    await expect(page.getByRole("heading", { name: "Day book" })).toBeVisible();
  });

  test("each report opens and downloads to Excel", async ({ page }) => {
    for (const key of ["day-book", "stock-summary", "outstanding", "sales-register", "purchase-register", "gst-rates"]) {
      await page.goto(`/reports/${key}?from=2020-04-01&to=2030-03-31`);
      await expect(page.locator("main table").first()).toBeVisible();
      const res = await page.request.get(`/export/reports/${key}?from=2020-04-01&to=2030-03-31`);
      expect(res.status(), key).toBe(200);
      expect(res.headers()["content-type"]).toContain("spreadsheet");
    }
  });

  test("the sales register switches between item-wise and client-wise with the same total", async ({ page }) => {
    await page.goto("/reports/sales-register?from=2020-04-01&to=2030-03-31");
    const itemTotal = await page.locator("[data-total-taxable]").innerText();
    await page.getByRole("link", { name: "Client-wise" }).click();
    await expect(page).toHaveURL(/by=party/);
    await expect(page.locator("[data-total-taxable]")).toHaveText(itemTotal);
  });

  test("staff cannot open the reports", async ({ browser }) => {
    const ctx = await browser.newContext({ storageState: "tests/e2e/.auth/staff.json" });
    const page = await ctx.newPage();
    await page.goto("/reports");
    await expect(page.locator("[data-report]")).toHaveCount(0);
    const res = await page.request.get("/export/reports/day-book");
    expect(res.status()).toBe(403);
    await ctx.close();
  });
});
