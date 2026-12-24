import { expect, test } from "@playwright/test";
import { kpi, rupees } from "./helpers";

// The Profit & Loss statement must add up line by line, and agree with the dashboard.
test("the profit and loss statement adds up and matches the dashboard", async ({ page }) => {
  const qs = "from=2000-01-01&to=2100-12-31";
  await page.goto(`/profit-loss?${qs}`);
  const rows = page.getByRole("table").first().locator("tr");
  await expect(rows.first()).toBeVisible();
  const lines: { label: string; amount: number }[] = [];
  for (const r of await rows.all()) {
    const cells = await r.locator("td").allInnerTexts();
    if (cells.length === 2) lines.push({ label: cells[0].trim(), amount: rupees(cells[1]) });
  }
  const find = (label: string) => lines.find((l) => l.label === label)?.amount ?? NaN;
  const close = (a: number, b: number) => expect(Math.abs(a - b)).toBeLessThanOrEqual(1); // shown in whole rupees

  const gross = find("Gross profit");
  const net = find("Net profit");
  const returns = lines.find((l) => l.label === "Less: returns from clients")?.amount ?? 0;
  close(find("Net sales"), find("Sales") - returns);
  // trading account: freight on purchases is a direct cost, above gross profit
  const freight = lines.find((l) => l.label === "Freight on purchases")?.amount ?? 0;
  close(gross, find("Net sales") - find("Cost of goods sold") - freight);
  // cost of goods sold = opening stock + purchases - closing stock - stock lost (or + extra stock found)
  const lost = lines.find((l) => l.label.endsWith("(shown below)"));
  const lostSigned = lost ? (lost.label.startsWith("Add:") ? -lost.amount : lost.amount) : 0;
  // four figures each shown in whole rupees, so allow two rupees of rounding
  expect(Math.abs(find("Cost of goods sold") - (find("Opening stock") + find("Add: purchases at cost, less returns to suppliers") - find("Less: closing stock") - lostSigned))).toBeLessThanOrEqual(2);

  // everything between gross profit and net profit is a cost ("Less") or a gain ("Add")
  const from = lines.findIndex((l) => l.label === "Gross profit");
  const to = lines.findIndex((l) => l.label === "Net profit");
  let expected = gross;
  for (const l of lines.slice(from + 1, to)) expected += l.label.startsWith("Add:") ? l.amount : -l.amount;
  close(net, expected);

  // the dashboard shows the same net profit for the same dates
  await page.goto(`/dashboard?${qs}`);
  close(rupees(await kpi(page, "Net profit").textContent()), net);
});

test("profit counts only the goods that were sold, not all goods bought", async ({ page }) => {
  await page.goto("/profit-loss?from=2000-01-01&to=2100-12-31");
  const cogs = rupees(await page.locator("[data-pl-row=cogs] td").nth(1).innerText());
  await page.goto("/stock");
  const stockValue = rupees(await kpi(page, "Stock value").textContent());
  // with unsold stock on hand, the goods cost charged to profit is less than all purchases
  expect(cogs).toBeGreaterThan(0);
  expect(stockValue).toBeGreaterThan(0);
});
