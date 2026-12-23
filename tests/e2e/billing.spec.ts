import { createHmac } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { choose, loginAs } from "./helpers";
import { newCustomer } from "./customer";
import { pool } from "./mail";

const KEY_SECRET = "mock_secret_for_tests";
const WEBHOOK_SECRET = "mock_webhook_secret";
const hmac = (secret: string, msg: string) => createHmac("sha256", secret).update(msg).digest("hex");


/** Clicks "Pay" for a plan and returns the Razorpay options the page handed to Checkout. */
async function startPay(page: Page, code: string) {
  await page.goto("/billing");
  await page.locator(`[data-plan="${code}"]`).getByRole("button", { name: /^Pay/ }).click();
  await page.waitForFunction(() => (window as unknown as { __rz?: unknown }).__rz);
  return page.evaluate(() => (window as unknown as { __rz: { order_id: string; amount: number; key: string } }).__rz);
}

const paidUntil = async (email: string) => (await pool.query('SELECT o."paidUntil", o."businessLimit", o."planCode" FROM "Organization" o JOIN "User" u ON u."orgId" = o.id WHERE u.email = $1', [email])).rows[0];

test.describe("public pricing page", () => {
  test.use({ storageState: { cookies: [], origins: [] } });
  test("shows all four prices and the custom plan", async ({ page }) => {
    await page.goto("/pricing");
    const text = await page.locator("[data-pricing]").innerText();
    for (const p of ["₹500", "₹5,000", "₹2,000", "₹20,000", "Custom"]) expect(text).toContain(p);
    await expect(page.locator("[data-plan-card]")).toHaveCount(2);
  });
  test("the monthly and yearly switch changes the big price but keeps every price on screen", async ({ page }) => {
    await page.goto("/pricing");
    const big = page.locator('[data-plan-card="5"] [data-price]');
    await expect(big).toHaveText("₹20,000");
    await page.locator("[data-pricing]").getByRole("radio", { name: /Monthly/ }).click();
    await expect(big).toHaveText("₹2,000");
    const text = await page.locator("[data-pricing]").innerText();
    for (const p of ["₹500", "₹5,000", "₹2,000", "₹20,000"]) expect(text).toContain(p);
    await expect(page.locator("[data-faq] details")).not.toHaveCount(0);
  });
});

test.describe("buying a plan", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("a new customer pays, the plan starts and one business can be added", async ({ browser }) => {
    const { ctx, page, email } = await newCustomer(browser);
    await page.goto("/billing");
    await expect(page.getByText("No plan").first()).toBeVisible();

    const rz = await startPay(page, "S1M");
    expect(rz.amount).toBe(50_000); // the price comes from the server
    const paymentId = "pay_test_1";
    await page.evaluate(
      ([o, p, s]) => (window as unknown as { __rz: { handler: (r: unknown) => void } }).__rz.handler({ razorpay_order_id: o, razorpay_payment_id: p, razorpay_signature: s }),
      [rz.order_id, paymentId, hmac(KEY_SECRET, `${rz.order_id}|${paymentId}`)],
    );
    await expect(page.getByText("Payment received")).toBeVisible();
    await page.reload();
    await expect(page.locator("[data-payments]")).toContainText("₹500");
    const org = await paidUntil(email);
    expect(org.businessLimit).toBe(1);
    expect(org.planCode).toBe("S1M");
    expect(new Date(org.paidUntil).getTime()).toBeGreaterThan(Date.now() + 27 * 86400000);

    // the plan lets the admin add exactly one business
    await page.goto("/businesses");
    await page.getByRole("button", { name: "New business" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Business name").fill("First Shop");
    await dialog.getByLabel("Owner's name").fill("Owner One");
    await dialog.getByLabel("Owner's email").fill(`first${Date.now()}@example.com`);
    await dialog.getByLabel("Password").fill("A-strong-pass-77");
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(dialog).toBeHidden();
    await page.reload();
    await expect(page.getByRole("button", { name: "New business" })).toHaveCount(0);
    await expect(page.getByText("Your plan allows 1 business")).toBeVisible();
    await ctx.close();
  });

  test("a payment with a wrong signature does nothing", async ({ browser }) => {
    const { ctx, page, email } = await newCustomer(browser);
    const rz = await startPay(page, "S1Y");
    await page.evaluate(
      ([o]) => (window as unknown as { __rz: { handler: (r: unknown) => void } }).__rz.handler({ razorpay_order_id: o, razorpay_payment_id: "pay_forged", razorpay_signature: "0".repeat(64) }),
      [rz.order_id],
    );
    await expect(page.locator("[role=alert]").filter({ hasText: "could not be verified" })).toBeVisible();
    expect((await paidUntil(email)).paidUntil).toBeNull();
    await ctx.close();
  });

  test("the webhook activates the plan once, and rejects forged or wrong-amount calls", async ({ browser, request }) => {
    const { ctx, page, email } = await newCustomer(browser);
    const rz = await startPay(page, "S5M");
    const body = (amount: number, id = "pay_hook_1") =>
      JSON.stringify({ event: "payment.captured", payload: { payment: { entity: { id, order_id: rz.order_id, amount, status: "captured" } } } });
    const post = (raw: string, sig: string) => request.post("/api/razorpay/webhook", { data: raw, headers: { "Content-Type": "application/json", "X-Razorpay-Signature": sig } });

    // forged signature
    expect((await post(body(200_000), "f".repeat(64))).status()).toBe(400);
    expect((await paidUntil(email)).paidUntil).toBeNull();
    // right signature, wrong amount
    const lowRaw = body(100);
    expect((await post(lowRaw, hmac(WEBHOOK_SECRET, lowRaw))).status()).toBe(200);
    expect((await paidUntil(email)).paidUntil).toBeNull();
    // the real thing
    const raw = body(200_000);
    expect((await post(raw, hmac(WEBHOOK_SECRET, raw))).status()).toBe(200);
    const first = await paidUntil(email);
    expect(first.businessLimit).toBe(5);
    expect(first.planCode).toBe("S5M");
    // Razorpay may send the same event again: nothing changes
    expect((await post(raw, hmac(WEBHOOK_SECRET, raw))).status()).toBe(200);
    expect((await paidUntil(email)).paidUntil).toEqual(first.paidUntil);
    const { rows } = await pool.query('SELECT count(*)::int AS n FROM "PlanOrder" WHERE "razorpayOrderId" = $1 AND status = \'PAID\'', [rz.order_id]);
    expect(rows[0].n).toBe(1);

    // from now on only this pack can be renewed: the other pack is not offered
    await page.goto("/billing");
    await expect(page.locator("[data-plan]")).toHaveCount(2);
    await expect(page.locator('[data-plan="S5M"]')).toBeVisible();
    await expect(page.locator('[data-plan="S5Y"]')).toBeVisible();
    await expect(page.locator('[data-plan="S1M"]')).toHaveCount(0);
    await ctx.close();
  });
});

test.describe("plan ended", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("during the 7 days after the end, records can be seen but not changed", async ({ browser }) => {
    const { ctx, page } = await loginAs(browser, "graceowner", "lapsed@12345");
    await expect(page.locator("[data-plan-banner]")).toContainText("Your plan has ended");
    await page.goto("/expenses");
    await page.getByRole("button", { name: "New entry" }).click();
    const dialog = page.getByRole("dialog");
    await choose(page, dialog.getByLabel("Category"), /Shop rent/);
    await dialog.getByLabel("Amount (₹)").fill("25");
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(dialog.getByRole("alert")).toContainText("plan has ended");
    await ctx.close();
  });

  test("the administrator can still open Billing, and sees a renew message", async ({ browser }) => {
    const { ctx, page } = await loginAs(browser, "graceadmin", "lapsed@12345");
    await page.goto("/billing");
    await expect(page.getByText("Your plan has ended. Records can be viewed")).toBeVisible();
    // they had the 1-business monthly pack, so they renew that pack (monthly or yearly)
    await expect(page.locator("[data-plan]")).toHaveCount(2);
    await expect(page.locator('[data-plan="S1M"]')).toBeVisible();
    await ctx.close();
  });

  test("after the grace period business logins are closed and the admin only reaches Billing", async ({ browser }) => {
    const owner = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const op = await owner.newPage();
    await op.goto("/login");
    await op.getByLabel("Email", { exact: true }).fill("lockedowner");
    await op.getByLabel("Password").fill("lapsed@12345");
    await op.getByRole("button", { name: "Log in", exact: true }).click();
    await expect(op.locator("p[role=alert]")).toContainText("subscription for this business has ended");
    await owner.close();

    const { ctx, page } = await loginAs(browser, "lockedadmin", "lapsed@12345");
    await page.goto("/billing");
    await expect(page.getByText("Locked").first()).toBeVisible();
    for (const p of ["/dashboard", "/outgoing", "/settings"]) {
      await page.goto(p);
      await expect(page, p).toHaveURL(/\/(billing|businesses)$/);
    }
    await ctx.close();
  });
});
