import { expect, test } from "@playwright/test";

/** the shortcuts load just after the page shows: wait until they are listening */
const ready = (page: import("@playwright/test").Page) => page.locator("html[data-shortcuts=on]").waitFor({ state: "attached" });
import { STAFF_STATE } from "./helpers";

// Tally-style keyboard shortcuts. The owner login is the default.

test.describe("keyboard shortcuts", () => {
  test.skip(({ isMobile }) => isMobile, "keyboard shortcuts are for computers");
  test("F8 opens a new sale from any page, and Esc closes it", async ({ page }) => {
    await page.goto("/dashboard");
    await ready(page);
    await page.keyboard.press("F8");
    await expect(page).toHaveURL(/\/outgoing\?new=sale/);
    await expect(page.getByRole("dialog", { name: "New sale" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page).not.toHaveURL(/new=sale/);
  });

  test("F9, F6 and F5 open a purchase, a receipt and a payment", async ({ page }) => {
    await page.goto("/dashboard");
    await ready(page);
    await page.keyboard.press("F9");
    await expect(page.getByRole("dialog", { name: "New purchase entry" })).toBeVisible();
    // shortcuts are ignored while a field has focus, so wait for the dialog to close first
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.keyboard.press("F6");
    await expect(page.getByRole("dialog", { name: "Payment received" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.keyboard.press("F5");
    await expect(page).toHaveURL(/\/payments\?new=payment/);
    await expect(page.getByRole("dialog", { name: "Payment made" })).toBeVisible();
  });

  test("Alt letters move between pages", async ({ page }) => {
    await page.goto("/dashboard");
    await ready(page);
    await page.keyboard.press("Alt+S");
    await expect(page).toHaveURL(/\/outgoing$/);
    await page.keyboard.press("Alt+P");
    await expect(page).toHaveURL(/\/incoming$/);
    await page.keyboard.press("Alt+L");
    await expect(page).toHaveURL(/\/ledger$/);
    await page.keyboard.press("Alt+D");
    await expect(page).toHaveURL(/\/dashboard$/);
  });

  test("keys do nothing while typing", async ({ page }) => {
    await page.goto("/outgoing");
    await ready(page);
    await page.keyboard.press("/");
    await expect(page.getByRole("searchbox", { name: "Search" })).toBeFocused();
    await page.keyboard.type("ab");
    await page.keyboard.press("F9");
    await page.keyboard.press("Alt+D");
    await expect(page).toHaveURL(/\/outgoing/);
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });

  test("? shows the help and Ctrl+K finds any page", async ({ page }) => {
    await page.goto("/outgoing");
    await ready(page);
    await page.keyboard.press("Shift+?");
    const help = page.locator("[data-shortcuts-help]");
    await expect(help).toBeVisible();
    await expect(help).toContainText("New sale");
    await expect(help).toContainText("F8");
    await page.keyboard.press("Escape");

    await page.keyboard.press("Control+k");
    const palette = page.locator("[data-command-palette]");
    await expect(palette).toBeVisible();
    await page.getByRole("textbox", { name: "Find a page or action" }).fill("profit");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/profit-loss/);
  });

  test("the footer link opens the shortcuts help", async ({ page }) => {
    await page.goto("/outgoing");
    await ready(page);
    await page.locator("[data-shortcuts-link]").click();
    await expect(page.locator("[data-shortcuts-help]")).toBeVisible();
  });
});

test.describe("staff shortcuts", () => {
  test.skip(({ isMobile }) => isMobile, "keyboard shortcuts are for computers");
  test.use({ storageState: STAFF_STATE });
  test("staff cannot jump to owner pages", async ({ page }) => {
    await page.goto("/outgoing");
    await ready(page);
    await page.keyboard.press("Alt+D");
    await page.keyboard.press("Alt+L");
    await expect(page).toHaveURL(/\/outgoing/);
    await page.keyboard.press("Alt+P");
    await expect(page).toHaveURL(/\/incoming$/);
  });
});
