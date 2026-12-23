import { expect, test, type Page } from "@playwright/test";
import { Pool } from "pg";
import { fakeIp } from "./helpers";

const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
test.afterAll(async () => {
  await pool.end();
});

/** The newest email sent to an address, read from the test outbox. */
async function lastMail(to: string, subject: RegExp): Promise<string> {
  for (let i = 0; i < 20; i++) {
    const { rows } = await pool.query('SELECT subject, body FROM "EmailOutbox" WHERE "toAddress" = $1 ORDER BY id DESC', [to]);
    const hit = rows.find((r) => subject.test(r.subject));
    if (hit) return hit.body as string;
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`No email "${subject}" for ${to}`);
}
const linkIn = (body: string) => body.match(/https?:\/\/\S+/)![0];

async function signUp(page: Page, email: string, over: Record<string, string> = {}) {
  await page.goto("/signup");
  await page.getByLabel("Your full name").fill(over.name ?? "Test Customer");
  await page.getByLabel("Company or business name").fill(over.company ?? "Test Traders");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel(/^Password\*?$/).fill(over.password ?? "Strong-pass-2026");
  await page.getByLabel("Confirm password").fill(over.confirm ?? over.password ?? "Strong-pass-2026");
  if (over.agree !== "no") await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Create account" }).click();
}

test.use({ storageState: { cookies: [], origins: [] }, extraHTTPHeaders: { "X-Forwarded-For": fakeIp() } });

test.describe("sign-up and email verification", () => {
  test("a new customer signs up, confirms the email and logs in", async ({ page }) => {
    const email = `new${Date.now()}@example.com`;
    await signUp(page, email);
    await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();

    // cannot log in until the address is confirmed
    await page.goto("/login");
    await page.getByLabel("Email", { exact: true }).fill(email);
    await page.getByLabel("Password").fill("Strong-pass-2026");
    await page.getByRole("button", { name: "Log in", exact: true }).click();
    await expect(page.locator("p[role=alert]")).toContainText("confirm your email");
    await expect(page).toHaveURL(/\/login/);

    const link = linkIn(await lastMail(email, /Confirm your email/));
    await page.goto(link);
    await page.getByRole("button", { name: "Confirm my email" }).click();
    await expect(page).toHaveURL(/\/login\?verified=1/);
    await expect(page.getByText("Email confirmed")).toBeVisible();

    // the same link cannot be used twice
    await page.goto(link);
    await expect(page.getByText("no longer valid")).toBeVisible();

    await page.goto("/login");
    await page.getByLabel("Email", { exact: true }).fill(email);
    await page.getByLabel("Password").fill("Strong-pass-2026");
    await page.getByRole("button", { name: "Log in", exact: true }).click();
    await expect(page).toHaveURL(/\/businesses$/);
    await expect(page.getByText("no active plan")).toBeVisible();
    await expect(page.getByRole("button", { name: "New business" })).toHaveCount(0);
  });

  test("the resend button sends a fresh link and the old one stops working", async ({ page }) => {
    const email = `resend${Date.now()}@example.com`;
    await signUp(page, email);
    const first = linkIn(await lastMail(email, /Confirm your email/));
    await page.goto("/login");
    await page.getByLabel("Email", { exact: true }).fill(email);
    await page.getByLabel("Password").fill("Strong-pass-2026");
    await page.getByRole("button", { name: "Log in", exact: true }).click();
    await page.getByRole("button", { name: "Send the confirmation email again" }).click();
    await expect(page.getByText("new link is on its way")).toBeVisible();
    await expect(async () => {
      const { rows } = await pool.query('SELECT 1 FROM "EmailOutbox" WHERE "toAddress" = $1 AND subject LIKE $2', [email, "Confirm%"]);
      expect(rows.length).toBe(2);
    }).toPass();
    await page.goto(first);
    await expect(page.getByText("no longer valid")).toBeVisible();
  });

  test("signing up with an existing email creates nothing and looks the same", async ({ page }) => {
    const email = `dup${Date.now()}@example.com`;
    await signUp(page, email);
    await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
    await signUp(page, email);
    await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
    await lastMail(email, /already have/);
    const { rows } = await pool.query('SELECT count(*)::int AS n FROM "User" WHERE email = $1', [email]);
    expect(rows[0].n).toBe(1);
  });

  test("bad details are refused with a clear message", async ({ page }) => {
    const cases: [Record<string, string>, string, string?][] = [
      [{ password: "short1" }, "at least 10 characters"],
      [{ password: "onlyletterspassword" }, "letters and numbers"],
      [{ confirm: "Different-pass-1" }, "do not match"],
      [{ agree: "no" }, "accept the terms"],
      [{ name: "A" }, "full name"],
    ];
    for (const [over, msg] of cases) {
      await signUp(page, `bad${Date.now()}@example.com`, over);
      await expect(page.locator("p[role=alert]")).toContainText(msg);
    }
    await signUp(page, "not-an-email");
    await expect(page.locator("p[role=alert]")).toContainText("valid email");
    const { rows } = await pool.query(`SELECT count(*)::int AS n FROM "User" WHERE email LIKE 'bad%'`);
    expect(rows[0].n).toBe(0);
  });
});

test.describe("forgot and reset password", () => {
  test("a customer resets the password with the emailed link, once only", async ({ page }) => {
    const email = `reset${Date.now()}@example.com`;
    await signUp(page, email);
    await page.goto("/forgot-password");
    await page.getByLabel("Email address").fill(email);
    await page.getByRole("button", { name: "Send reset link" }).click();
    await expect(page.getByText("If an account exists")).toBeVisible();

    const link = linkIn(await lastMail(email, /Reset your/));
    await page.goto(link);
    await page.getByLabel("New password", { exact: true }).fill("weak");
    await page.getByLabel("Confirm new password").fill("weak");
    await page.getByRole("button", { name: "Change password" }).click();
    await expect(page.locator("p[role=alert]")).toContainText("at least 10 characters");

    await page.getByLabel("New password", { exact: true }).fill("Brand-new-pass-77");
    await page.getByLabel("Confirm new password").fill("Brand-new-pass-77");
    await page.getByRole("button", { name: "Change password" }).click();
    await expect(page).toHaveURL(/\/login\?reset=1/);

    await page.goto(link);
    await expect(page.getByText("no longer valid")).toBeVisible();

    // the old password no longer works, the new one does (reset also confirms the address)
    await page.goto("/login");
    await page.getByLabel("Email", { exact: true }).fill(email);
    await page.getByLabel("Password").fill("Strong-pass-2026");
    await page.getByRole("button", { name: "Log in", exact: true }).click();
    await expect(page.locator("p[role=alert]")).toContainText("Wrong email or password");
    await page.getByLabel("Password").fill("Brand-new-pass-77");
    await page.getByRole("button", { name: "Log in", exact: true }).click();
    await expect(page).toHaveURL(/\/businesses$/);
  });

  test("an unknown email gets the same answer and no mail", async ({ page }) => {
    const email = `ghost${Date.now()}@example.com`;
    await page.goto("/forgot-password");
    await page.getByLabel("Email address").fill(email);
    await page.getByRole("button", { name: "Send reset link" }).click();
    await expect(page.getByText("If an account exists")).toBeVisible();
    const { rows } = await pool.query('SELECT 1 FROM "EmailOutbox" WHERE "toAddress" = $1', [email]);
    expect(rows.length).toBe(0);
  });

  test("a made-up token shows an invalid-link page", async ({ page }) => {
    await page.goto("/reset-password?token=" + "a".repeat(43));
    await expect(page.getByText("no longer valid")).toBeVisible();
    await page.goto("/verify?token=junk");
    await expect(page.getByText("no longer valid")).toBeVisible();
  });
});

test("the public auth pages open without a login", async ({ page }) => {
  for (const p of ["/signup", "/forgot-password"]) {
    await page.goto(p);
    await expect(page, p).toHaveURL(new RegExp(p));
  }
});
