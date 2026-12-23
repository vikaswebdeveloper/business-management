import { expect, test } from "@playwright/test";
import { loginAs } from "./helpers";

test.use({ storageState: { cookies: [], origins: [] } });

test("the platform owner's login expires within 12 hours, others last longer", async ({ browser }) => {
  const plat = await loginAs(browser, "platform", "platform@1234");
  const pc = (await plat.ctx.cookies()).find((c) => c.name.includes("bms_session"))!;
  expect(pc.expires * 1000 - Date.now()).toBeLessThanOrEqual(12 * 3600_000 + 60_000);
  await plat.ctx.close();
  const own = await loginAs(browser, "owner", "owner@1234");
  const oc = (await own.ctx.cookies()).find((c) => c.name.includes("bms_session"))!;
  expect(oc.expires * 1000 - Date.now()).toBeGreaterThan(7 * 86400_000);
  await own.ctx.close();
});

test("business owners and staff cannot open the administrator's pages", async ({ browser }) => {
  for (const [u, p] of [["owner", "owner@1234"], ["staff", "staff@1234"], ["shopowner", "shop@12345"]]) {
    const { ctx, page } = await loginAs(browser, u, p);
    for (const path of ["/businesses", "/billing"]) {
      await page.goto(path);
      await expect(page, `${u} ${path}`).not.toHaveURL(new RegExp(`${path}$`));
    }
    await ctx.close();
  }
});

test("an administrator only sees their own organisation's businesses", async ({ browser }) => {
  const { ctx, page } = await loginAs(browser, "graceadmin", "lapsed@12345");
  await page.goto("/businesses");
  const text = await page.locator("main").first().innerText();
  expect(text).toContain("Grace Traders shop");
  for (const other of ["Shree Laxmi Trading Co.", "Sai Kirana Store", "Locked Traders shop"]) expect(text).not.toContain(other);
  await ctx.close();
});

test("the payment webhook refuses requests without a valid signature", async ({ request }) => {
  const body = JSON.stringify({ event: "payment.captured", payload: { payment: { entity: { id: "pay_x", order_id: "order_x", amount: 1 } } } });
  expect((await request.post("/api/razorpay/webhook", { data: body, headers: { "Content-Type": "application/json" } })).status()).toBe(400);
  expect((await request.post("/api/razorpay/webhook", { data: body, headers: { "Content-Type": "application/json", "X-Razorpay-Signature": "00" } })).status()).toBe(400);
  expect((await request.get("/api/razorpay/webhook")).status()).toBeGreaterThanOrEqual(400);
});
