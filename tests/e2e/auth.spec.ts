import { expect, test } from "@playwright/test";
import { STAFF_STATE } from "./helpers";

test.describe("signed out", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("redirects to login with next", async ({ page }) => {
    await page.goto("/outgoing?status=PENDING");
    await expect(page).toHaveURL(/\/login\?next=%2Foutgoing%3Fstatus%3DPENDING/);
  });

  test("wrong password keeps the username", async ({ page }) => {
    await page.goto("/login");
    await page.fill("#username", "owner");
    await page.fill("#password", "wrong-password");
    await page.click("button[type=submit]");
    await expect(page.locator("p[role=alert]")).toHaveText("Wrong email or password");
    await expect(page.locator("#username")).toHaveValue("owner");
  });

  test("exports need login", async ({ request }) => {
    const res = await request.get("/export/stock", { maxRedirects: 0 });
    expect([307, 401]).toContain(res.status());
  });
});

test.describe("owner", () => {
  test("sees 4 groups and 13 links", async ({ page }) => {
    await page.goto("/dashboard");
    const nav = page.locator("aside nav");
    await expect(nav.locator("a")).toHaveCount(13);
    await expect(nav.getByText(/^(Overview|Buy and sell|Products|People and accounts)$/)).toHaveCount(4);
  });
});

test.describe("staff", () => {
  test.use({ storageState: STAFF_STATE });

  test("menu has 7 links", async ({ page }) => {
    await page.goto("/outgoing");
    await expect(page.locator("aside nav a")).toHaveCount(7);
  });

  test("owner pages redirect to outgoing", async ({ page }) => {
    for (const p of ["/dashboard", "/ledger", "/ageing", "/staff", "/profit-loss", "/activity", "/settings"]) {
      await page.goto(p);
      await expect(page).toHaveURL(/\/outgoing/);
    }
  });

  test("no edit or delete even with ?edit=", async ({ page }) => {
    await page.goto("/outgoing?edit=1");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.locator("[aria-label=Delete]")).toHaveCount(0);
    await expect(page.locator("a[aria-label=Edit]")).toHaveCount(0);
  });

  test("excel export is limited", async ({ request }) => {
    expect((await request.get("/export/outgoing")).status()).toBe(200);
    expect((await request.get("/export/ledger", { maxRedirects: 0 })).status()).toBe(403);
  });
});
