import { expect, test } from "@playwright/test";
import { choose } from "./helpers";
import { pool } from "./mail";

// Books: ledger accounts and journal vouchers, with a trial balance and a balance sheet that always agree.
test.describe.configure({ mode: "serial" });

const tag = `${Date.now() % 100000}`;
const capital = `Capital ${tag}`;
const bank = `Bank ${tag}`;
const interest = `Interest ${tag}`;

test.afterAll(async () => {
  const ids = (await pool.query(`SELECT id FROM "LedgerAccount" WHERE name = ANY($1)`, [[capital, bank, interest]])).rows.map((r) => r.id);
  if (ids.length) {
    await pool.query(`DELETE FROM "Journal" WHERE "debitAccountId" = ANY($1) OR "creditAccountId" = ANY($1)`, [ids]);
    await pool.query(`DELETE FROM "LedgerAccount" WHERE id = ANY($1)`, [ids]);
  }
});

test("an owner adds accounts and a journal voucher; the trial balance and balance sheet agree", async ({ page }) => {
  await page.goto("/books");
  for (const [name, group] of [
    [capital, /^Capital account/],
    [bank, /^Bank accounts/],
    [interest, /^Other income/],
  ] as const) {
    await page.getByRole("button", { name: "New account" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Account name").fill(name);
    await choose(page, dialog.getByLabel("Group", { exact: true }), group);
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.locator(`[data-account="${name}"]`)).toBeVisible();
  }

  await page.goto("/books/journal");
  for (const [dr, cr, amount] of [
    [bank, capital, "50000"],
    [bank, interest, "1200"],
  ]) {
    await page.getByRole("button", { name: "New voucher" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Amount (₹)").fill(amount);
    await choose(page, dialog.getByLabel("Debit account"), new RegExp(`^${dr}`));
    await choose(page, dialog.getByLabel("Credit account"), new RegExp(`^${cr}`));
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(dialog).toBeHidden();
  }
  await expect(page.locator("[data-record]").filter({ hasText: `${bank} Dr / ${interest} Cr` })).toBeVisible();

  await page.goto("/books");
  await expect(page.locator(`[data-account="${bank}"] [data-balance]`)).toHaveText("₹51,200 Dr");

  await page.goto("/books/trial-balance");
  await expect(page.locator("[data-trial-balance]")).toContainText(capital);
  await expect(page.locator("[data-difference]")).toHaveCount(0);
  await expect(page.locator("[data-total-debit]")).toHaveText(await page.locator("[data-total-credit]").innerText());

  await page.goto("/books/balance-sheet");
  const totals = page.locator("[data-bs-total]");
  await expect(totals).toHaveCount(2);
  await expect(totals.nth(0)).toHaveText(await totals.nth(1).innerText());

  // the interest shows as other income on the Profit & Loss page
  await page.goto("/profit-loss");
  await expect(page.getByText("Add: other income (Books)")).toBeVisible();
});

test("staff cannot open the books", async ({ browser }) => {
  const ctx = await browser.newContext({ storageState: "tests/e2e/.auth/staff.json" });
  const page = await ctx.newPage();
  await page.goto("/books");
  await expect(page.locator("aside nav")).not.toContainText("Books");
  await expect(page.getByRole("heading", { name: "Books", exact: true })).toHaveCount(0);
  await ctx.close();
});
