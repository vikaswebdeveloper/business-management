import { expect, test } from "@playwright/test";
import { pool } from "./mail";

// The Location filter (?loc=) narrows lists to clients and suppliers of one city or state.

async function ownerCity(type: "CLIENT" | "SUPPLIER"): Promise<{ city: string; others: number }> {
  const b = (await pool.query(`SELECT "businessId" FROM "User" WHERE username = 'owner'`)).rows[0].businessId;
  const rows = (
    await pool.query(
      `SELECT city, count(*)::int AS n FROM "Party" WHERE "businessId" = $1 AND type = $2 AND city IS NOT NULL AND city <> '' GROUP BY city ORDER BY n DESC`,
      [b, type],
    )
  ).rows as { city: string; n: number }[];
  return { city: rows[0].city, others: rows.length - 1 };
}

test("sales show only clients from the chosen city", async ({ page }) => {
  const { city } = await ownerCity("CLIENT");
  await page.goto(`/outgoing?from=2000-01-01&loc=${encodeURIComponent(city)}`);
  await expect(page.getByLabel("locations")).toContainText(city);
  const cards = page.locator("[data-record]");
  const n = await cards.count();
  for (let i = 0; i < Math.min(n, 10); i++) await expect(cards.nth(i)).toContainText(city);
  // the Excel link carries the filter
  await expect(page.locator("[data-excel]")).toHaveAttribute("href", new RegExp(`loc=${encodeURIComponent(city).replace(/%20/g, "(%20|\\+)")}`));
});

test("the location list offers cities and whole states", async ({ page }) => {
  await page.goto("/outgoing");
  await page.getByLabel("locations").click();
  await expect(page.getByRole("option", { name: /^All of / }).first()).toBeVisible();
  await page.keyboard.press("Escape");
});

test("clients and suppliers and ageing filter by location", async ({ page }) => {
  const { city } = await ownerCity("CLIENT");
  const b = (await pool.query(`SELECT "businessId" FROM "User" WHERE username = 'owner'`)).rows[0].businessId;
  const names = (
    await pool.query(`SELECT name FROM "Party" WHERE "businessId" = $1 AND type = 'CLIENT' AND lower(city) <> lower($2)`, [b, city])
  ).rows.map((r) => r.name as string);
  await page.goto(`/ledger?loc=${encodeURIComponent(city)}`);
  const text = await page.locator("main table").innerText();
  for (const other of names) expect(text).not.toContain(other);
  await page.goto(`/ageing?loc=${encodeURIComponent(city)}`);
  await expect(page.getByLabel("locations")).toContainText(city);
  const ageing = await page.locator("main table").innerText();
  for (const other of names) expect(ageing).not.toContain(other);
});

test("the statement shows HSN codes instead of every item", async ({ page }) => {
  const b = (await pool.query(`SELECT "businessId" FROM "User" WHERE username = 'owner'`)).rows[0].businessId;
  const party = (await pool.query(`SELECT p.id FROM "Party" p JOIN "Outgoing" o ON o."partyId" = p.id WHERE p."businessId" = $1 LIMIT 1`, [b])).rows[0];
  await page.goto(`/ledger/${party.id}`);
  await expect(page.getByRole("columnheader", { name: "Particulars (HSN)" })).toBeVisible();
  const cells = await page.locator("[data-particulars]").allInnerTexts();
  expect(cells.length).toBeGreaterThan(0);
  // no "@ rate" lists any more
  for (const c of cells) expect(c).not.toMatch(/ @ \d/);
});
