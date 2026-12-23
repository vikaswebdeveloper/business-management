import { expect, test } from "@playwright/test";
import { loginAs } from "./helpers";
import { newCustomer } from "./customer";
import { lastMail, pool } from "./mail";

test.use({ storageState: { cookies: [], origins: [] } });

const plusDays = (n: number) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);

test.describe("platform owner: customers", () => {
  test("overview shows totals and every customer, and the filters work", async ({ browser }) => {
    const { ctx, page } = await loginAs(browser, "platform", "platform@1234");
    await expect(page).toHaveURL(/\/platform$/);
    for (const k of ["Customers", "Revenue this month", "Revenue in total", "Open messages"]) await expect(page.locator(`[data-kpi="${k}"]`)).toBeVisible();
    for (const name of ["Demo Traders", "Grace Traders", "Locked Traders"]) await expect(page.locator("tbody")).toContainText(name);

    await page.goto("/platform?state=LOCKED");
    await expect(page.locator("tbody tr")).toHaveCount(1);
    await expect(page.locator("tbody")).toContainText("Locked Traders");
    await page.goto("/platform?state=GRACE");
    await expect(page.locator("tbody")).toContainText("Grace Traders");
    await expect(page.locator("tbody")).not.toContainText("Demo Traders");
    await page.goto("/platform?q=demo%20traders");
    await expect(page.locator("tbody tr")).toHaveCount(1);
    await ctx.close();
  });

  test("a customer page shows plan, businesses and logins but no business records", async ({ browser }) => {
    const { ctx, page } = await loginAs(browser, "platform", "platform@1234");
    await page.getByRole("link", { name: "Demo Traders" }).click();
    await expect(page.getByRole("heading", { name: "Demo Traders" })).toBeVisible();
    await expect(page.locator("[data-plan-summary]")).toContainText("5 businesses".replace("5 businesses", "5"));
    await expect(page.getByText("Shree Laxmi Trading Co.")).toBeVisible();
    await expect(page.getByText("Sai Kirana Store")).toBeVisible();
    const text = await page.locator("main").first().innerText();
    // none of the customer's own records are visible to the platform owner
    for (const secret of ["Patel Fashion House", "Grey Fabric"]) expect(text).not.toContain(secret);
    await page.goto("/platform/customers/999999");
    await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
    await ctx.close();
  });

  test("setting a plan by hand, adding days and suspending all reach the customer", async ({ browser }) => {
    const c = await newCustomer(browser);
    const { rows } = await pool.query('SELECT "orgId" FROM "User" WHERE email = $1', [c.email]);
    const orgId = rows[0].orgId as number;

    const { ctx, page } = await loginAs(browser, "platform", "platform@1234");
    await page.goto(`/platform/customers/${orgId}`);
    await expect(page.getByText("Email confirmed")).toBeVisible();

    // a reason is required
    await page.getByLabel("Businesses allowed").fill("3");
    await page.getByLabel("Plan ends on").fill(plusDays(60));
    await page.getByRole("button", { name: "Set plan" }).click();
    await expect(page.locator("p[role=alert]")).toContainText("short reason");
    await page.getByLabel(/^Reason/).fill("Custom plan agreed by phone");
    await page.getByRole("button", { name: "Set plan" }).click();
    await expect(page.getByText("Saved.").first()).toBeVisible();
    await expect(page.locator("[data-plan-summary]")).toContainText("Custom");
    await expect(page.getByText("Plan set by hand")).toBeVisible();

    // the customer sees it and can add businesses up to the new limit
    await c.page.goto("/businesses");
    await expect(c.page.locator('[data-kpi="Businesses"]')).toContainText("0 of 3");
    await expect(c.page.getByRole("button", { name: "New business" })).toBeVisible();

    // suspend: the customer is logged out and cannot log back in
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "Suspend customer" }).click();
    await expect(page.getByRole("button", { name: "Switch customer on" })).toBeVisible();
    await c.page.goto("/businesses");
    await expect(c.page).toHaveURL(/\/login/);
    await c.page.getByLabel("Email", { exact: true }).fill(c.email);
    await c.page.getByLabel("Password").fill("Strong-pass-2026");
    await c.page.getByRole("button", { name: "Log in", exact: true }).click();
    await expect(c.page.locator("p[role=alert]")).toContainText("switched off");

    await page.getByRole("button", { name: "Switch customer on" }).click();
    await expect(page.getByRole("button", { name: "Suspend customer" })).toBeVisible();
    await c.page.getByRole("button", { name: "Log in", exact: true }).click();
    await expect(c.page).toHaveURL(/\/businesses$/);

    // free days
    await page.getByLabel("Free days").fill("10");
    await page.getByRole("button", { name: "Add free days" }).click();
    await expect(page.getByText("Added 10 free days")).toBeVisible();
    await ctx.close();
    await c.ctx.close();
  });

  test("the platform owner can email the administrator a password reset link", async ({ browser }) => {
    const c = await newCustomer(browser);
    const { rows } = await pool.query('SELECT "orgId" FROM "User" WHERE email = $1', [c.email]);
    const { ctx, page } = await loginAs(browser, "platform", "platform@1234");
    await page.goto(`/platform/customers/${rows[0].orgId}`);
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "Send password reset email" }).click();
    await expect(page.getByText("Done.")).toBeVisible();
    expect(await lastMail(c.email, /Reset your/)).toContain("/reset-password?token=");
    await ctx.close();
    await c.ctx.close();
  });
});

test.describe("messages from the support page", () => {
  test("a visitor sends a message, the platform owner sees it and marks it done", async ({ browser, page }) => {
    const stamp = `Need a quote for 8 businesses ${Date.now()}`;
    await page.goto("/support");
    await page.getByLabel("Your name").fill("Rakesh Shah");
    await page.getByLabel("Email address").fill("rakesh@example.com");
    await page.getByLabel("Message").fill(stamp);
    await page.getByRole("button", { name: "Send message" }).click();
    await expect(page.getByText("Message sent")).toBeVisible();

    const { ctx, page: p } = await loginAs(browser, "platform", "platform@1234");
    await p.goto("/platform/queries");
    const card = p.locator("[data-query]").filter({ hasText: stamp });
    await expect(card).toContainText("Rakesh Shah");
    await expect(card).toContainText("rakesh@example.com");
    await expect(card.getByRole("link", { name: "Reply by email" })).toHaveAttribute("href", /^mailto:rakesh@example\.com/);
    await card.getByRole("button", { name: "Mark done" }).click();
    await expect(p.locator("[data-query]").filter({ hasText: stamp })).toHaveCount(0);
    await p.goto("/platform/queries?show=done");
    await expect(p.locator("[data-query]").filter({ hasText: stamp })).toHaveCount(1);
    await ctx.close();
  });

  test("bad input is refused and robots are ignored", async ({ page }) => {
    await page.goto("/support");
    await page.getByRole("button", { name: "Send message" }).click();
    await expect(page.locator("p[role=alert]")).toContainText("Enter your name");
    await page.getByLabel("Your name").fill("Bot");
    await page.getByLabel("Email address").fill("nope");
    await page.getByRole("button", { name: "Send message" }).click();
    await expect(page.locator("p[role=alert]")).toContainText("valid email");
    await page.getByLabel("Email address").fill("bot@example.com");
    await page.getByLabel("Message").fill("short");
    await page.getByRole("button", { name: "Send message" }).click();
    await expect(page.locator("p[role=alert]")).toContainText("few words");

    // a robot fills the hidden field: it looks like success but nothing is stored
    await page.getByLabel("Message").fill("This is spam from a robot, long enough.");
    await page.locator("input[name=website]").evaluate((el: HTMLInputElement) => (el.value = "http://spam.example"));
    await page.getByRole("button", { name: "Send message" }).click();
    await expect(page.getByText("Message sent")).toBeVisible();
    const { rows } = await pool.query(`SELECT 1 FROM "Enquiry" WHERE email = 'bot@example.com'`);
    expect(rows.length).toBe(0);
  });
});

test.describe("who can open the platform pages", () => {
  test("customers and staff are kept out of every platform page", async ({ browser }) => {
    for (const [u, p] of [["admin", "admin@1234"], ["owner", "owner@1234"], ["staff", "staff@1234"]]) {
      const { ctx, page } = await loginAs(browser, u, p);
      for (const path of ["/platform", "/platform/payments", "/platform/queries", "/platform/customers/1"]) {
        await page.goto(path);
        await expect(page, `${u} ${path}`).not.toHaveURL(/\/platform/);
      }
      await ctx.close();
    }
  });

  test("signed-out visitors are sent to log in", async ({ page }) => {
    for (const path of ["/platform", "/platform/payments", "/platform/queries"]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/login/);
    }
  });

  test("the payments page lists money received", async ({ browser }) => {
    const { ctx, page } = await loginAs(browser, "platform", "platform@1234");
    await page.goto("/platform/payments");
    await expect(page.getByRole("heading", { name: "Payments" }).first()).toBeVisible();
    await expect(page.locator('[data-kpi="Received in total"]')).toBeVisible();
    await ctx.close();
  });
});
