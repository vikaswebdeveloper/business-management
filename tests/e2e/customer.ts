import { expect, type Browser } from "@playwright/test";
import { fakeIp } from "./helpers";
import { lastMail, linkIn } from "./mail";

/** A brand new customer with a confirmed email and no plan. */
export async function newCustomer(browser: Browser) {
  const email = `pay${Date.now()}${Math.floor(Math.random() * 1000)}@example.com`;
  const ctx = await browser.newContext({ storageState: { cookies: [], origins: [] }, extraHTTPHeaders: { "X-Forwarded-For": fakeIp() } });
  const page = await ctx.newPage();
  // stand-in for Razorpay Checkout: it records the options so the test can finish the payment itself
  await page.addInitScript(() => {
    class FakeRazorpay {
      opts: Record<string, unknown>;
      constructor(o: Record<string, unknown>) {
        this.opts = o;
      }
      on() {}
      open() {
        (window as unknown as { __rz: unknown }).__rz = this.opts;
      }
    }
    (window as unknown as { Razorpay: unknown }).Razorpay = FakeRazorpay;
  });
  await page.goto("/signup");
  await page.getByLabel("Your full name").fill("Pay Tester");
  await page.getByLabel("Company or business name").fill("Pay Traders");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel(/^Password\*?$/).fill("Strong-pass-2026");
  await page.getByLabel("Confirm password").fill("Strong-pass-2026");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await page.goto(linkIn(await lastMail(email, /Confirm your email/)));
  await page.getByRole("button", { name: "Confirm my email" }).click();
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password").fill("Strong-pass-2026");
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page).toHaveURL(/\/businesses$/);
  return { ctx, page, email };
}
