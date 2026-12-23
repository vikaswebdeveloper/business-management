import { expect, type Locator, type Page } from "@playwright/test";

/** Opens a styled dropdown (retrying until the list shows) and picks an option. */
export async function choose(page: Page, trigger: Locator, option: string | RegExp) {
  const list = page.getByRole("listbox");
  for (let i = 0; i < 5; i++) {
    await trigger.click();
    if (await list.waitFor({ state: "visible", timeout: 1500 }).then(() => true, () => false)) break;
  }
  await page.getByRole("option", { name: option }).first().click();
  await expect(list).toBeHidden();
}

export function kpi(page: Page, label: string): Locator {
  return page.locator(`[data-kpi="${label}"] [data-kpi-value]`).first();
}

export function rupees(text: string | null): number {
  return Number((text ?? "").replace(/[^\d.-]/g, ""));
}

export const STAFF_STATE = "tests/e2e/.auth/staff.json";
export const OWNER_STATE = "tests/e2e/.auth/owner.json";

/** Opens a record card (it starts collapsed) if it is not open yet. */
export async function openCard(card: Locator) {
  const btn = card.locator("button[aria-expanded]").first();
  if ((await btn.getAttribute("aria-expanded")) !== "true") await btn.click();
  await expect(btn).toHaveAttribute("aria-expanded", "true");
}

export const SHOP_STATE = "tests/e2e/.auth/shopowner.json";
export const ADMIN_STATE = "tests/e2e/.auth/admin.json";
export const PLATFORM_STATE = "tests/e2e/.auth/platform.json";

/** Logs in on a brand new browser context (so a test never shares a session with another test). */
export async function loginAs(browser: import("@playwright/test").Browser, username: string, password: string) {
  const ctx = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const page = await ctx.newPage();
  await page.goto("/login");
  await page.fill("#username", username);
  await page.fill("#password", password);
  await page.click("button[type=submit]");
  await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30000 });
  return { ctx, page };
}

/**
 * A made-up client address. Sign-up is limited per IP address, and every test runs from the same machine, so each
 * test that signs people up pretends to come from its own address (the app reads X-Forwarded-For, as set by the host).
 */
export const fakeIp = () => `10.${1 + Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}.${1 + Math.floor(Math.random() * 250)}`;
