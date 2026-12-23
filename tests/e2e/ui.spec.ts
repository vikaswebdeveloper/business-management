import { expect, test } from "@playwright/test";

test("theme toggle switches and persists", async ({ page }) => {
  await page.goto("/stock");
  await expect(page.locator("aside")).toHaveCount(1);
  const html = page.locator("html");
  const wasDark = await html.evaluate((el) => el.classList.contains("dark"));
  await page.locator("aside [aria-label='Toggle theme']").click();
  await expect.poll(() => html.evaluate((el) => el.classList.contains("dark"))).toBe(!wasDark);
  await expect(html).not.toHaveClass(/theme-switching/);
  const saved = await page.evaluate(() => localStorage.getItem("theme"));
  expect(saved).toBe(wasDark ? "light" : "dark");
  await page.reload();
  expect(await html.evaluate((el) => el.classList.contains("dark"))).toBe(!wasDark);
  await expect(page.locator("aside")).toHaveCount(1);
  await page.locator("aside [aria-label='Toggle theme']").click();
});

test("sidebar collapses and expands", async ({ page }) => {
  await page.goto("/stock");
  const aside = page.locator("aside");
  const w0 = (await aside.boundingBox())!.width;
  await page.getByRole("button", { name: "Collapse sidebar" }).click();
  await expect.poll(async () => (await aside.boundingBox())!.width).toBeLessThan(w0 / 2);
  await page.keyboard.press("Control+b");
  await expect.poll(async () => (await aside.boundingBox())!.width).toBeGreaterThan(w0 - 2);
});

test("back to top appears and works", async ({ page }) => {
  await page.goto("/outgoing?from=2000-01-01");
  await expect(page.locator("[data-record]")).toHaveCount(50);
  const btn = page.getByTestId("back-to-top");
  await expect(btn).toHaveAttribute("aria-hidden", "true");
  await expect
    .poll(async () => {
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      return btn.getAttribute("aria-hidden");
    })
    .toBe("false");
  await btn.click();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThan(5);
});

test("business settings save", async ({ page }) => {
  await page.goto("/settings");
  await page.locator("#b-businessName").fill("Shree Laxmi Trading Co.");
  await page.getByRole("button", { name: "Save details" }).click();
  await expect(page.getByRole("status")).toHaveText("Saved");
});

test("the logo and the site name in the app go to the home page", async ({ page }) => {
  await page.goto("/stock");
  await expect(page.locator("aside")).toHaveCount(1);
  const brand = page.locator("aside").getByRole("link", { name: "Business Manager home" });
  await expect(brand).toHaveAttribute("href", "/");
  await brand.click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator("h1").first()).toContainText("Run your business from one place");
});

test("the footer logo goes to the home page", async ({ page }) => {
  await page.goto("/stock");
  await page.locator("footer").getByRole("link", { name: "Business Manager home" }).click();
  await expect(page).toHaveURL(/\/$/);
});

test("on the phone the menu logo goes home too", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto("/stock");
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.getByRole("dialog").getByRole("link", { name: "Business Manager home" }).click();
  await expect(page).toHaveURL(/\/$/);
});
