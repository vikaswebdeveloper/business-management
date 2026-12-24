import { expect, test } from "@playwright/test";
import { choose, openCard, STAFF_STATE } from "./helpers";
import { pool } from "./mail";

// Quotations and purchase orders change nothing in stock, balances or GST until they are turned into a sale or purchase.
test.describe.configure({ mode: "serial" });

const ownerBusiness = async () => (await pool.query(`SELECT "businessId" FROM "User" WHERE username = 'owner'`)).rows[0].businessId as number;

test("a quotation is saved without touching sales, then accepted and turned into a sale", async ({ page }) => {
  const businessId = await ownerBusiness();
  const salesBefore = Number((await pool.query(`SELECT count(*) FROM "Outgoing" WHERE "businessId" = $1`, [businessId])).rows[0].count);
  const note = `E2E quote ${Date.now() % 100000}`;
  let orderId: number | null = null;
  try {
    await page.goto("/quotations");
    await expect(page.locator("[data-section-tabs]").getByRole("link", { name: "Quotations" })).toBeVisible();
    await page.getByRole("button", { name: "New quotation" }).click();
    const dialog = page.getByRole("dialog");
    await choose(page, dialog.getByLabel(/^Client\*?$/), /Patel Fashion House/);
    await choose(page, dialog.getByLabel("Item 1"), "Grey Fabric");
    await dialog.getByLabel("Quantity 1").fill("10");
    await dialog.getByLabel("Note").fill(note);
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(dialog).toBeHidden();

    const row = (await pool.query(`SELECT id, "orderNo", status, amount::float AS amount FROM "Order" WHERE "businessId" = $1 AND note = $2`, [businessId, note])).rows[0];
    orderId = row.id;
    expect(row.orderNo).toMatch(/^QT\/\d{2}-\d{2}\/\d{4}$/);
    expect(row.status).toBe("OPEN");
    expect(row.amount).toBeGreaterThan(690); // 10 x 69 plus GST
    // nothing was sold yet
    expect(Number((await pool.query(`SELECT count(*) FROM "Outgoing" WHERE "businessId" = $1`, [businessId])).rows[0].count)).toBe(salesBefore);

    const card = page.locator("[data-record]").filter({ hasText: row.orderNo }).first();
    await expect(card.locator("[data-order-status]")).toHaveText("Open");
    await openCard(card);
    await card.locator("[data-order-accept]").click();
    await expect(card.locator("[data-order-status]")).toHaveText("Accepted");

    // the printed quotation is not a tax invoice
    const [popup] = await Promise.all([page.context().waitForEvent("page"), card.locator("a[aria-label='Print quotation']").click()]);
    await popup.waitForLoadState();
    await expect(popup.locator("[data-tax-sheet]")).toContainText("Quotation");
    await expect(popup.locator("[data-tax-sheet]")).not.toContainText("Tax invoice");
    await popup.close();

    page.once("dialog", (d) => d.accept());
    await card.locator("[data-convert-order]").click();
    await expect(page).toHaveURL(/\/outgoing\?edit=\d+/);
    const saleId = Number(new URL(page.url()).searchParams.get("edit"));
    const sale = (await pool.query(`SELECT "challanNo", "invoiceNo", amount::float AS amount FROM "Outgoing" WHERE id = $1`, [saleId])).rows[0];
    expect(sale.challanNo).toBe(row.orderNo);
    expect(sale.invoiceNo).toBeTruthy();
    expect(sale.amount).toBe(row.amount);
    const after = (await pool.query(`SELECT status, "convertedOutgoingId" FROM "Order" WHERE id = $1`, [orderId])).rows[0];
    expect(after.status).toBe("CONVERTED");
    expect(after.convertedOutgoingId).toBe(saleId);

    // a converted quotation is read-only and cannot be converted again
    await page.goto(`/quotations?q=${encodeURIComponent(row.orderNo)}`);
    const done = page.locator("[data-record]").filter({ hasText: row.orderNo }).first();
    await expect(done.locator("[data-order-status]")).toHaveText("Converted");
    await openCard(done);
    await expect(done.locator("[data-convert-order]")).toHaveCount(0);
    await expect(done.locator("a[aria-label=Edit]")).toHaveCount(0);
  } finally {
    if (orderId) {
      const o = (await pool.query(`SELECT "convertedOutgoingId" FROM "Order" WHERE id = $1`, [orderId])).rows[0];
      await pool.query(`DELETE FROM "Order" WHERE id = $1`, [orderId]);
      if (o?.convertedOutgoingId) {
        await pool.query(`DELETE FROM "AuditLog" WHERE entity = 'outgoing' AND "entityId" = $1`, [o.convertedOutgoingId]);
        await pool.query(`DELETE FROM "Outgoing" WHERE id = $1`, [o.convertedOutgoingId]);
      }
    }
  }
});

test.describe("staff", () => {
  test.use({ storageState: STAFF_STATE });

  test("see quotations and purchase orders but cannot change their status or turn a purchase order into a purchase", async ({ page }) => {
    const businessId = await ownerBusiness();
    const party = (await pool.query(`SELECT id FROM "Party" WHERE "businessId" = $1 AND type = 'SUPPLIER' ORDER BY id LIMIT 1`, [businessId])).rows[0];
    const no = `PO/99-00/${String(Date.now() % 10000).padStart(4, "0")}`;
    const po = await pool.query(
      `INSERT INTO "Order" ("businessId", kind, "orderNo", date, "partyId", amount, taxable) VALUES ($1, 'PO', $2, CURRENT_DATE::timestamp, $3, 100, 100) RETURNING id`,
      [businessId, no, party.id],
    );
    try {
      await page.goto(`/purchase-orders?q=${encodeURIComponent(no)}`);
      const card = page.locator("[data-record]").filter({ hasText: no }).first();
      await expect(card).toBeVisible();
      await openCard(card);
      await expect(card.locator("[data-convert-order]")).toHaveCount(0);
      await expect(card.locator("[data-order-accept]")).toHaveCount(0);
      await expect(card.locator("[aria-label=Delete]")).toHaveCount(0);
      await page.goto("/quotations");
      await expect(page.getByRole("button", { name: "New quotation" })).toBeVisible();
    } finally {
      await pool.query(`DELETE FROM "Order" WHERE id = $1`, [po.rows[0].id]);
    }
  });
});
