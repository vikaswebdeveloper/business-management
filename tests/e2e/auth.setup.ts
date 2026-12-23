import { test as setup, expect } from "@playwright/test";

// One saved login per kind of user, used by the other tests.
for (const [role, user, pass] of [
  ["owner", "owner", "owner@1234"],
  ["staff", "staff", "staff@1234"],
  ["shopowner", "shopowner", "shop@12345"],
  ["admin", "admin", "admin@1234"],
  ["platform", "platform", "platform@1234"],
] as const) {
  setup(`log in as ${role}`, async ({ page }) => {
    await page.goto("/login");
    await page.fill("#username", user);
    await page.fill("#password", pass);
    await page.click("button[type=submit]");
    await expect(page).not.toHaveURL(/\/login/);
    await page.context().storageState({ path: `tests/e2e/.auth/${role}.json` });
  });
}
