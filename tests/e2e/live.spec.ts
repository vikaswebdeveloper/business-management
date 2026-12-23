import { expect, test } from "@playwright/test";
import { pool } from "./mail";

// Entries made somewhere else (another login, another device) appear on an open page without reloading it.

test("the change marker needs a login and gives no data", async ({ browser }) => {
  const anon = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const res = await anon.request.get("/api/live", { maxRedirects: 0 });
  expect(res.status()).not.toBe(200);
  await anon.close();
});

test("a new entry made elsewhere shows up on the open page", async ({ page }) => {
  await page.goto("/expenses");
  await expect(page.getByRole("heading", { name: "Expenses" })).toBeVisible();
  const first = await (await page.request.get("/api/live")).json();
  expect(typeof first.stamp).toBe("string");

  const note = `Live check ${Date.now()}`;
  const owner = (await pool.query(`SELECT id, "businessId" FROM "User" WHERE username = 'owner'`)).rows[0];
  const cat = (await pool.query(`SELECT id FROM "Option" WHERE "businessId" = $1 AND kind = 'EXPENSE_CATEGORY' ORDER BY id LIMIT 1`, [owner.businessId])).rows[0];
  const exp = await pool.query(
    `INSERT INTO "Expense" ("businessId", date, "categoryId", amount, "paidTo", note, "createdById") VALUES ($1, CURRENT_DATE::timestamp, $2, 123, $3, $3, $4) RETURNING id`,
    [owner.businessId, cat.id, note, owner.id],
  );
  await pool.query(`INSERT INTO "AuditLog" ("businessId", "userId", action, entity, "entityId", summary) VALUES ($1, $2, 'CREATE', 'Expense', $3, $4)`, [
    owner.businessId,
    owner.id,
    exp.rows[0].id,
    note,
  ]);
  try {
    const next = await (await page.request.get("/api/live")).json();
    expect(next.stamp).not.toBe(first.stamp);
    // no reload here: the page picks the change up by itself
    await expect(page.getByText(note).first()).toBeVisible({ timeout: 25_000 });
  } finally {
    await pool.query(`DELETE FROM "AuditLog" WHERE entity = 'Expense' AND "entityId" = $1`, [exp.rows[0].id]);
    await pool.query(`DELETE FROM "Expense" WHERE id = $1`, [exp.rows[0].id]);
  }
});
