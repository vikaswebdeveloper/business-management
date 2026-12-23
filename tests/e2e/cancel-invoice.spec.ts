import { expect, test } from "@playwright/test";
import { openCard } from "./helpers";
import { pool } from "./mail";

// Cancelling a sales invoice keeps its number on record but takes it out of sales, stock and balances.
test.describe.configure({ mode: "serial" });

test("an owner cancels an invoice with a reason; it moves to the Cancelled tab", async ({ page }) => {
  const owner = (await pool.query(`SELECT id, "businessId" FROM "User" WHERE username = 'owner'`)).rows[0];
  const party = (await pool.query(`SELECT id FROM "Party" WHERE "businessId" = $1 AND type = 'CLIENT' ORDER BY id LIMIT 1`, [owner.businessId])).rows[0];
  const item = (await pool.query(`SELECT id FROM "Item" WHERE "businessId" = $1 ORDER BY id LIMIT 1`, [owner.businessId])).rows[0];
  const no = `CXL/${Date.now() % 100000}`;
  const sale = await pool.query(
    `INSERT INTO "Outgoing" ("businessId", date, "partyId", amount, taxable, "invoiceNo", "challanNo") VALUES ($1, CURRENT_DATE::timestamp, $2, 500, 500, $3, $3) RETURNING id`,
    [owner.businessId, party.id, no],
  );
  const id = sale.rows[0].id;
  await pool.query(`INSERT INTO "OutgoingLine" ("outgoingId", "itemId", quantity, rate, amount) VALUES ($1, $2, 5, 100, 500)`, [id, item.id]);
  try {
    await page.goto(`/outgoing?q=${encodeURIComponent(no)}`);
    const card = page.locator("[data-record]").filter({ hasText: no }).first();
    await openCard(card);
    await card.locator("[data-cancel-invoice]").click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText(`Cancel invoice ${no}`);
    // a reason is required
    await dialog.getByLabel("Reason").fill("x");
    await dialog.getByRole("button", { name: "Cancel invoice" }).click();
    await expect(dialog.locator("p[role=alert]")).toContainText("reason");
    await dialog.getByLabel("Reason").fill("Duplicate bill");
    await dialog.getByRole("button", { name: "Cancel invoice" }).click();
    await expect(dialog).toBeHidden();

    // gone from All sales, listed under Cancelled with its number and reason
    await page.goto(`/outgoing?q=${encodeURIComponent(no)}`);
    await expect(page.locator("[data-record]").filter({ hasText: no })).toHaveCount(0);
    await page.goto(`/outgoing?cancelled=1&q=${encodeURIComponent(no)}`);
    const gone = page.locator("[data-record]").filter({ hasText: no }).first();
    await expect(gone.locator("[data-cancelled]")).toBeVisible();
    await openCard(gone);
    await expect(gone).toContainText("Duplicate bill");
    await expect(gone.locator("[data-cancel-invoice]")).toHaveCount(0);

    const row = (await pool.query(`SELECT cancelled, "cancelReason", "invoiceNo" FROM "Outgoing" WHERE id = $1`, [id])).rows[0];
    expect(row).toMatchObject({ cancelled: true, cancelReason: "Duplicate bill", invoiceNo: no });

    // the print still opens, marked cancelled
    await page.goto(`/print/outgoing/${id}`);
    await expect(page.locator("[data-sheet-title]")).toContainText("Cancelled");
  } finally {
    await pool.query(`DELETE FROM "AuditLog" WHERE entity = 'outgoing' AND "entityId" = $1`, [id]);
    await pool.query(`DELETE FROM "Outgoing" WHERE id = $1`, [id]);
  }
});

test("staff do not see the cancel button", async ({ browser }) => {
  const ctx = await browser.newContext({ storageState: "tests/e2e/.auth/staff.json" });
  const page = await ctx.newPage();
  await page.goto("/outgoing");
  await expect(page.locator("[data-cancel-invoice]")).toHaveCount(0);
  await ctx.close();
});
