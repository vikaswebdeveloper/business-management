import ExcelJS from "exceljs";
import { expect, test } from "@playwright/test";
import { kpi, rupees } from "./helpers";

async function load(buf: Buffer) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf as unknown as ArrayBuffer);
  return wb;
}

test("delivery Excel matches the filtered page", async ({ page, request }) => {
  const qs = "from=2000-01-01&status=PENDING";
  await page.goto(`/outgoing?${qs}`);
  const deliveries = rupees(await kpi(page, "Deliveries").textContent());
  const sales = rupees(await kpi(page, "Sales value").textContent());
  const res = await request.get(`/export/outgoing?${qs}`);
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toContain("spreadsheetml");
  const wb = await load(await res.body());
  const ws = wb.getWorksheet("Deliveries")!;
  let count = 0;
  let total = 0;
  ws.eachRow((row, n) => {
    if (n <= 3) return;
    const first = row.getCell(1).value;
    if (first === "Total") {
      const v = row.getCell(8).value as { result?: number };
      total = v.result ?? 0;
    } else count++;
  });
  expect(count).toBe(deliveries);
  expect(Math.round(total)).toBe(sales);
});

for (const kind of [
  "incoming",
  "outgoing",
  "payments",
  "expenses",
  "staff-payments",
  "stock",
  "prices",
  "ledger",
  "ageing",
  "profit-loss",
  "returns",
  "adjustments",
  "statement",
]) {
  test(`export ${kind} is a valid workbook`, async ({ request, page }) => {
    let path = `/export/${kind}?from=2000-01-01`;
    if (kind === "statement") {
      await page.goto("/ledger");
      const href = (await page.locator("tbody a[href^='/ledger/']").first().getAttribute("href")) ?? "";
      path += `&id=${href.split("/").pop()}`;
    }
    const res = await request.get(path);
    expect(res.status()).toBe(200);
    const wb = await load(await res.body());
    expect(wb.worksheets.length).toBeGreaterThan(0);
  });
}

test("unknown export is 404", async ({ request }) => {
  expect((await request.get("/export/nothing")).status()).toBe(404);
});
