import { expect, test } from "@playwright/test";
import { choose, loginAs } from "./helpers";

// The admin is the customer: one login that can open every business of the organisation.
test.describe("administrator", () => {
  test("starts on the businesses page and lists every business", async ({ browser }) => {
    const { ctx, page } = await loginAs(browser, "admin", "admin@1234");
    await expect(page).toHaveURL(/\/businesses$/);
    await expect(page.getByRole("heading", { name: "Your businesses" })).toBeVisible();
    const cards = page.locator("[data-business-card]");
    expect(await cards.count()).toBeGreaterThanOrEqual(2);
    await expect(cards.filter({ hasText: "Shree Laxmi Trading Co." })).toContainText("Transport or distribution");
    await expect(cards.filter({ hasText: "Sai Kirana Store" })).toContainText("Shop or retail");
    await ctx.close();
  });

  test("with no business chosen the app pages send the admin back to choose one", async ({ browser }) => {
    const { ctx, page } = await loginAs(browser, "admin", "admin@1234");
    for (const p of ["/dashboard", "/outgoing", "/ledger", "/settings"]) {
      await page.goto(p);
      await expect(page, p).toHaveURL(/\/businesses$/);
    }
    expect((await page.request.get("/export/stock")).status()).toBe(403);
    await ctx.close();
  });

  test("opens a business, switches to another and sees different data each time", async ({ browser }) => {
    const { ctx, page } = await loginAs(browser, "admin", "admin@1234");
    await page.locator("[data-business-card]").filter({ hasText: "Shree Laxmi Trading Co." }).getByRole("button", { name: /Open/ }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.locator("aside [data-business-name]")).toHaveText("Shree Laxmi Trading Co.");
    await expect(page.locator("aside nav").getByRole("link", { name: "Trips" })).toBeVisible();
    await page.goto("/outgoing");
    await expect(page.locator("main")).toContainText("Patel Fashion House");

    // the admin has owner-level rights inside a business
    await page.goto("/settings");
    await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
    await page.goto("/ledger");
    await expect(page.getByRole("heading", { name: "Clients & suppliers" })).toBeVisible();

    await choose(page, page.locator("aside").getByLabel("Switch business"), "Sai Kirana Store");
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.locator("aside [data-business-name]")).toHaveText("Sai Kirana Store");
    await expect(page.locator("aside nav").getByRole("link", { name: "Trips" })).toHaveCount(0);
    await page.goto("/outgoing?from=2000-01-01");
    const text = await page.locator("main").innerText();
    expect(text).not.toContain("Patel Fashion House");
    await ctx.close();
  });

  test("creates a business with its own login, and that login only sees the new business", async ({ browser }) => {
    const { ctx, page } = await loginAs(browser, "admin", "admin@1234");
    const n = Date.now();
    const username = `mart${n}@example.com`;
    await page.getByRole("button", { name: "New business" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Business name").fill(`Test Mart ${n}`);
    await choose(page, dialog.getByLabel("Type of business"), /Shop or retail/);
    await dialog.getByLabel("Owner's name").fill("Mart Owner");
    await dialog.getByLabel("Owner's email").fill(username);
    await dialog.getByLabel("Password").fill("short");
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(dialog.getByRole("alert")).toContainText("at least 10"); // password rules apply
    await dialog.getByLabel("Password").fill("A-strong-pass-77");
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.locator("[data-business-card]").filter({ hasText: `Test Mart ${n}` })).toContainText(username);

    const { ctx: ownerCtx, page: owner } = await loginAs(browser, username, "A-strong-pass-77");
    await expect(owner).toHaveURL(/\/dashboard$/);
    await expect(owner.locator("aside [data-business-name]")).toHaveText(`Test Mart ${n}`);
    // a new business gets a set-up checklist on the dashboard
    const checklist = owner.locator("[data-setup-checklist]");
    await expect(checklist).toContainText("0 of 5 done");
    await expect(checklist.getByRole("link", { name: /Add your products/ })).toHaveAttribute("href", "/settings?tab=items");
    // trips are off for a shop, and the owner can turn them on
    await expect(owner.locator("aside nav").getByRole("link", { name: "Trips" })).toHaveCount(0);
    await owner.goto("/settings");
    await owner.getByLabel("Phone").first().fill("98250 11111");
    await owner.getByRole("checkbox", { name: /Record trips/ }).check();
    await owner.getByRole("button", { name: "Save details" }).click();
    await expect(owner.getByText("Saved")).toBeVisible();
    await owner.goto("/dashboard");
    await expect(owner.locator("aside nav").getByRole("link", { name: "Trips" })).toBeVisible();
    await expect(checklist).toContainText("1 of 5 done");
    // the owner can put the checklist away, and it stays away
    await checklist.getByRole("button", { name: "Hide" }).click();
    await expect(checklist).toHaveCount(0);
    await owner.reload();
    await expect(owner.locator("[data-setup-checklist]")).toHaveCount(0);
    await owner.goto("/outgoing?from=2000-01-01");
    await expect(owner.getByText("No sales match.")).toBeVisible(); // a new business starts empty
    await owner.goto("/settings?tab=lists");
    await expect(owner.getByText("Payment modes")).toBeVisible(); // but already has its lists
    await owner.goto("/businesses");
    await expect(owner).toHaveURL(/\/dashboard$/);
    await ownerCtx.close();
    await ctx.close();
  });

  test("a new business login cannot reuse an email that already has a login", async ({ browser }) => {
    const { ctx, page } = await loginAs(browser, "admin", "admin@1234");
    await page.getByRole("button", { name: "New business" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Business name").fill("Duplicate Test");
    await dialog.getByLabel("Owner's name").fill("Someone");
    await dialog.getByLabel("Owner's email").fill("not-an-email");
    await dialog.getByLabel("Password").fill("A-strong-pass-77");
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(dialog.getByRole("alert")).toContainText("valid email");
    await dialog.getByLabel("Owner's email").fill("Demo@Gmail.com"); // the demo login, in other letter case
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(dialog.getByRole("alert")).toContainText("already has a login");
    await ctx.close();
  });

  test("the plan limit stops the admin adding more businesses than they pay for", async ({ browser }) => {
    const { ctx, page } = await loginAs(browser, "admin", "admin@1234");
    await page.goto("/businesses");
    // the demo plan allows 5 businesses
    for (let guard = 0; guard < 6; guard++) {
      await expect(page.getByRole("heading", { name: "Your businesses" })).toBeVisible();
      const button = page.getByRole("button", { name: "New business" });
      if ((await button.count()) === 0) break;
      const n = `${Date.now()}${guard}`;
      await button.click();
      const dialog = page.getByRole("dialog");
      await dialog.getByLabel("Business name").fill(`Limit Test ${n}`);
      await dialog.getByLabel("Owner's name").fill("Limit Owner");
      await dialog.getByLabel("Owner's email").fill(`lim${n}@example.com`);
      await dialog.getByLabel("Password").fill("A-strong-pass-77");
      await dialog.getByRole("button", { name: "Save" }).click();
      await expect(dialog).toBeHidden();
      await page.reload();
    }
    await expect(page.getByRole("button", { name: "New business" })).toHaveCount(0);
    await expect(page.getByText(/Your plan allows 5 businesses/)).toBeVisible();
    await ctx.close();
  });

  test("switching a business off signs its users out and blocks their login; switching on restores it", async ({ browser }) => {
    const { ctx, page } = await loginAs(browser, "admin", "admin@1234");
    const n = Date.now();
    const name = `Off Test ${n}`;
    // use an existing small business created by the earlier test if the plan is full, otherwise create one
    let card = page.locator("[data-business-card]").filter({ hasText: /Limit Test|Test Mart/ }).first();
    if ((await card.count()) === 0) {
      await page.getByRole("button", { name: "New business" }).click();
      const dialog = page.getByRole("dialog");
      await dialog.getByLabel("Business name").fill(name);
      await dialog.getByLabel("Owner's name").fill("Off Owner");
      await dialog.getByLabel("Owner's email").fill(`off${n}@example.com`);
      await dialog.getByLabel("Password").fill("A-strong-pass-77");
      await dialog.getByRole("button", { name: "Save" }).click();
      await expect(dialog).toBeHidden();
      card = page.locator("[data-business-card]").filter({ hasText: name });
    }
    const username = ((await card.locator("dd").innerText()) ?? "").split(",")[0].replace(/\s*\(staff\)/, "").trim();
    const password = "A-strong-pass-77";

    const { ctx: c2, page: p2 } = await loginAs(browser, username, password);
    await expect(p2).toHaveURL(/\/dashboard$/);

    page.once("dialog", (d) => d.accept());
    await card.getByRole("button", { name: "Switch off" }).click();
    await expect(card.getByRole("button", { name: "Switch on" })).toBeVisible();

    await p2.goto("/outgoing"); // the signed-in user is sent away
    await expect(p2).toHaveURL(/\/login/);
    await p2.fill("#username", username);
    await p2.fill("#password", password);
    await p2.click("button[type=submit]");
    await expect(p2.locator("p[role=alert]")).toContainText("switched off");

    await card.getByRole("button", { name: "Switch on" }).click();
    await expect(card.getByRole("button", { name: "Switch off" })).toBeVisible();
    await p2.fill("#password", password);
    await p2.click("button[type=submit]");
    await expect(p2).toHaveURL(/\/dashboard$/);
    await c2.close();
    await ctx.close();
  });

  test("the admin cannot open the platform page", async ({ browser }) => {
    const { ctx, page } = await loginAs(browser, "admin", "admin@1234");
    await page.goto("/platform");
    await expect(page).toHaveURL(/\/businesses$/);
    await ctx.close();
  });
});

// The platform owner runs the service: sees every customer, but never works inside a business.
test.describe("platform owner", () => {
  test("lands on the customers page", async ({ browser }) => {
    const { ctx, page } = await loginAs(browser, "platform", "platform@1234");
    await expect(page).toHaveURL(/\/platform$/);
    await expect(page.getByRole("heading", { name: "Customers" })).toBeVisible();
    await expect(page.locator("tbody")).toContainText("Demo Traders");
    await expect(page.locator("tbody")).toContainText("admin");
    await expect(page.locator("aside nav a")).toHaveText(["Customers", "Payments", "Messages", "Emails", "Site settings"]);
    await expect(page.locator("aside [data-business-name]")).toHaveText("Platform");
    await ctx.close();
  });

  test("cannot open any business page or export", async ({ browser }) => {
    const { ctx, page } = await loginAs(browser, "platform", "platform@1234");
    for (const p of ["/dashboard", "/outgoing", "/ledger", "/settings", "/stock", "/businesses", "/summary"]) {
      await page.goto(p);
      await expect(page, p).toHaveURL(/\/platform$/);
    }
    expect((await page.request.get("/export/stock")).status()).toBe(403);
    await page.goto("/print/outgoing/1");
    await expect(page).toHaveURL(/\/platform$/);
    await ctx.close();
  });

  test("the account page works for every kind of login", async ({ browser }) => {
    for (const [u, p, role] of [
      ["platform", "platform@1234", "Platform owner"],
      ["admin", "admin@1234", "Administrator"],
    ] as const) {
      const { ctx, page } = await loginAs(browser, u, p);
      await page.goto("/account");
      await expect(page.getByRole("main").getByText(role, { exact: true })).toBeVisible();
      await ctx.close();
    }
  });
});
