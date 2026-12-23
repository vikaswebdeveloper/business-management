import ExcelJS from "exceljs";
import { expect, test } from "@playwright/test";
import { STAFF_STATE, choose, openCard } from "./helpers";

const OWNER_PAGES = ["/dashboard", "/ledger", "/ageing", "/staff", "/profit-loss", "/activity", "/settings", "/summary"];
const ALL_PAGES = [...OWNER_PAGES, "/incoming", "/outgoing", "/stock", "/payments", "/expenses", "/returns", "/account", "/print/outgoing/1", "/print/summary", "/export/stock"];

test.describe("signed out", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("every page and download needs a login", async ({ request }) => {
    for (const p of ALL_PAGES) {
      const res = await request.get(p, { maxRedirects: 0 });
      expect([307, 308, 401], p).toContain(res.status());
      if (res.status() !== 401) expect(res.headers()["location"], p).toContain("/login");
    }
  });

  test("security headers are on every response", async ({ request }) => {
    for (const p of ["/login", "/manifest.webmanifest"]) {
      const h = (await request.get(p)).headers();
      expect(h["content-security-policy"], p).toContain("frame-ancestors 'none'");
      expect(h["content-security-policy"]).toContain("object-src 'none'");
      expect(h["content-security-policy"]).toContain("default-src 'self'");
      expect(h["x-frame-options"]).toBe("DENY");
      expect(h["x-content-type-options"]).toBe("nosniff");
      expect(h["referrer-policy"]).toBe("strict-origin-when-cross-origin");
      expect(h["strict-transport-security"]).toContain("max-age=");
      expect(h["permissions-policy"]).toContain("camera=()");
      // popups are allowed so the bank pages opened by Razorpay Checkout can talk back
      expect(h["cross-origin-opener-policy"]).toBe("same-origin-allow-popups");
      expect(h["content-security-policy"]).toContain("script-src 'self' 'unsafe-inline' https://checkout.razorpay.com");
      expect(h["x-powered-by"]).toBeUndefined();
    }
  });

  test("search engines are told to stay away", async ({ request }) => {
    const robots = await (await request.get("/robots.txt")).text();
    expect(robots).toContain("Disallow: /");
    const html = await (await request.get("/login")).text();
    expect(html).toMatch(/<meta name="robots" content="noindex/);
  });

  test("login cannot redirect to another site", async ({ page }) => {
    await page.goto("/login?next=//evil.example.com/steal");
    await page.fill("#username", "owner");
    await page.fill("#password", "owner@1234");
    await page.click("button[type=submit]");
    await expect(page).not.toHaveURL(/\/login/);
    expect(new URL(page.url()).hostname).toBe("localhost");
  });

  test("login error does not reveal which part was wrong", async ({ page }) => {
    await page.goto("/login");
    await page.fill("#username", "no-such-user");
    await page.fill("#password", "whatever-1234");
    await page.click("button[type=submit]");
    const a = await page.locator("p[role=alert]").textContent();
    await page.fill("#username", "owner");
    await page.fill("#password", "whatever-1234");
    await page.click("button[type=submit]");
    await expect(page.locator("p[role=alert]")).toHaveText(a!);
  });

  test("repeated wrong passwords lock the account for a while", async ({ page }) => {
    await page.goto("/login");
    await page.fill("#username", "lock.test.user");
    for (let i = 0; i < 5; i++) {
      await page.fill("#password", `wrong-password-${i}`);
      await page.click("button[type=submit]");
      await expect(page.locator("p[role=alert]")).toBeVisible();
    }
    await page.fill("#password", "wrong-password-again");
    await page.click("button[type=submit]");
    await expect(page.locator("p[role=alert]")).toContainText("Too many failed attempts");
  });

  test("injection attempts in the login form are just wrong passwords", async ({ page }) => {
    await page.goto("/login");
    await page.fill("#username", "owner' OR '1'='1");
    await page.fill("#password", "' OR '1'='1");
    await page.click("button[type=submit]");
    await expect(page.locator("p[role=alert]")).toHaveText("Wrong email or password");
    await expect(page).toHaveURL(/\/login/);
  });
});

test.describe("session cookie", () => {
  test("is httpOnly and same-site, and is not readable from scripts", async ({ page, context }) => {
    await page.goto("/dashboard");
    const cookie = (await context.cookies()).find((c) => c.name.endsWith("bms_session"));
    expect(cookie).toBeDefined();
    expect(cookie!.httpOnly).toBe(true);
    expect(cookie!.sameSite).toBe("Lax");
    expect(cookie!.path).toBe("/");
    expect(await page.evaluate(() => document.cookie)).not.toContain("bms_session");
  });

  test("a forged session cookie is not accepted", async ({ browser }) => {
    const ctx = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    await ctx.addCookies([{ name: "bms_session", value: "forged-token-value-1234567890", domain: "localhost", path: "/" }]);
    const page = await ctx.newPage();
    await page.goto("/ledger");
    await expect(page).toHaveURL(/\/login/);
    await ctx.close();
  });
});

test.describe("staff limits", () => {
  test.use({ storageState: STAFF_STATE });

  test("owner-only pages, downloads and prints are refused", async ({ page, request }) => {
    for (const p of OWNER_PAGES) {
      await page.goto(p);
      await expect(page, p).toHaveURL(/\/outgoing/);
    }
    for (const p of ["/export/ledger", "/export/ageing", "/export/profit-loss", "/export/statement?id=1", "/export/staff-payments"]) {
      expect((await request.get(p, { maxRedirects: 0 })).status(), p).toBe(403);
    }
    await page.goto("/print/statement/1");
    await expect(page).toHaveURL(/\/outgoing/);
    await page.goto("/print/summary");
    await expect(page).toHaveURL(/\/outgoing/);
  });
});

test.describe("hostile input", () => {
  test("script tags in notes are shown as text and never run", async ({ page }) => {
    const payload = "<img src=x onerror=\"window.__xss=1\"><script>window.__xss=2</script>";
    await page.goto("/expenses");
    await page.getByRole("button", { name: "New entry" }).click();
    const dialog = page.getByRole("dialog");
    await choose(page, dialog.getByLabel("Category"), /Miscellaneous/);
    await dialog.getByLabel("Amount (₹)").fill("11");
    await dialog.getByLabel("Paid to").fill("=HYPERLINK(\"http://evil.example\")");
    await dialog.getByLabel("Note").fill(payload);
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(dialog).toBeHidden();
    await page.reload();
    const card = page.locator("[data-record]").filter({ hasText: "HYPERLINK" }).first();
    await openCard(card);
    await expect(card).toContainText("<img src=x");
    expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();
    expect(await page.locator("img[src='x']").count()).toBe(0);
  });

  test("formula-looking text is neutralised in Excel exports", async ({ page, request }) => {
    await page.goto("/expenses");
    const res = await request.get("/export/expenses?from=2000-01-01");
    expect(res.status()).toBe(200);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load((await res.body()) as unknown as ArrayBuffer);
    let found = false;
    wb.getWorksheet("Expenses")!.eachRow((row) => {
      const v = row.getCell(3).value;
      if (typeof v === "string" && v.includes("HYPERLINK")) {
        found = true;
        expect(v.startsWith("'")).toBe(true);
      }
    });
    expect(found).toBe(true);
  });

  test("SQL-looking searches and filters are harmless", async ({ page, request }) => {
    for (const q of ["'; DROP TABLE \"Incoming\"; --", "' OR 1=1 --", "%", "\\", "\u0000"]) {
      const res = await request.get(`/outgoing?q=${encodeURIComponent(q)}&from=2000-01-01`);
      expect(res.status(), q).toBe(200);
    }
    for (const bad of ["party=abc", "party=1;DROP", "status=%27", "page=-5", "page=99999999999999", "from=not-a-date", "to=2026-99-99", "edit=abc"]) {
      const res = await request.get(`/outgoing?${bad}`);
      expect(res.status(), bad).toBe(200);
    }
    await page.goto("/outgoing?from=2000-01-01");
    await expect(page.locator("[data-record]").first()).toBeVisible(); // the table still exists
  });

  test("oversized and malformed form values are rejected with a clear message", async ({ page }) => {
    await page.goto("/expenses");
    await page.getByRole("button", { name: "New entry" }).click();
    const dialog = page.getByRole("dialog");
    await choose(page, dialog.getByLabel("Category"), /Miscellaneous/);
    await dialog.getByLabel("Amount (₹)").fill("99999999999");
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(dialog.getByRole("alert")).toContainText("too large");
    await dialog.getByLabel("Amount (₹)").fill("10");
    await dialog.getByLabel("Note").fill("x".repeat(1200));
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(dialog.getByRole("alert")).toContainText("too long");
  });

  test("weak passwords are refused on the account page", async ({ page }) => {
    await page.goto("/account");
    await page.locator("#cp-current").fill("owner@1234");
    await page.locator("#cp-next").fill("short1");
    await page.locator("#cp-confirm").fill("short1");
    await page.getByRole("button", { name: "Change password" }).click();
    await expect(page.locator("p[role=alert]")).toContainText("at least 10");
  });
});

test.describe("service worker", () => {
  test("is not cached for long", async ({ request }) => {
    const h = (await request.get("/sw.js")).headers();
    expect(h["cache-control"]).toContain("no-cache");
  });
});
