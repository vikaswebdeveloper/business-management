import { expect, test, type Browser } from "@playwright/test";

// The newer pages (accounts, billing, businesses, platform) must fit a phone screen without sideways scrolling.
const PHONE = { viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };

const GROUPS: { state: string | null; pages: string[] }[] = [
  { state: null, pages: ["/", "/pricing", "/signup", "/login", "/forgot-password", "/support"] },
  { state: "tests/e2e/.auth/owner.json", pages: ["/dashboard", "/summary", "/stock", "/prices", "/ledger", "/ageing", "/settings", "/activity"] },
  { state: "tests/e2e/.auth/admin.json", pages: ["/businesses", "/billing", "/account"] },
  { state: "tests/e2e/.auth/platform.json", pages: ["/platform", "/platform/customers/1", "/platform/payments", "/platform/queries"] },
];

async function open(browser: Browser, state: string | null) {
  const ctx = await browser.newContext({ ...PHONE, storageState: state ?? { cookies: [], origins: [] } });
  return { ctx, page: await ctx.newPage() };
}

for (const g of GROUPS) {
  test(`fits a phone: ${g.pages.join(", ")}`, async ({ browser }) => {
    const { ctx, page } = await open(browser, g.state);
    for (const p of g.pages) {
      await page.goto(p);
      await page.waitForLoadState("networkidle");
      const { sw, w } = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, w: window.innerWidth }));
      expect(sw, `${p} is wider than the phone`).toBeLessThanOrEqual(w + 1);
      if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/phone${p.replace(/\//g, "_") || "_home"}.png`, fullPage: false });
    }
    await ctx.close();
  });
}
