import { expect, test } from "@playwright/test";
import { STAFF_STATE } from "./helpers";

// GST returns: owner only; the downloads have the shape the GST portals expect.

const PAGES = [
  { path: "/gst", marker: "[data-gst-overview]" },
  { path: "/gst/gstr1", marker: "[data-gstr1]" },
  { path: "/gst/gstr1?t=hsn", marker: "[data-gstr1]" },
  { path: "/gst/gstr3b", marker: "[data-gstr3b]" },
  { path: "/gst/reconcile", marker: "[data-gst-reconcile]" },
  { path: "/gst/ledger", marker: "[data-gst-ledger]" },
  { path: "/gst/ledger?t=party", marker: "[data-gst-ledger]" },
];

test.describe("GST returns for the owner", () => {
  for (const p of PAGES) {
    test(`${p.path} opens`, async ({ page }) => {
      await page.goto(p.path);
      await expect(page.locator(p.marker)).toBeVisible();
      await expect(page.locator("[data-gst-tabs]")).toBeVisible();
      await expect(page.locator("[data-gst-period]")).toBeVisible();
    });
  }

  test("the period picker changes the address", async ({ page }) => {
    await page.goto("/gst/gstr3b?fy=2026-27&p=Q2");
    await expect(page.locator("[data-gstr3b]")).toContainText("Quarter 2");
    await expect(page.locator("[data-gst-setoff]")).toBeVisible();
  });

  test("GSTR-1 JSON has the portal tables", async ({ page }) => {
    const res = await page.request.get("/export/gst/gstr1?fy=2026-27&p=11&format=json");
    expect(res.status()).toBe(200);
    expect(res.headers()["content-disposition"]).toContain("GSTR1-");
    const j = await res.json();
    for (const k of ["gstin", "fp", "b2b", "b2cl", "b2cs", "cdnr", "cdnur", "exp", "nil", "hsn", "doc_issue"]) expect(j).toHaveProperty(k);
    expect(j.fp).toBe("112026");
  });

  test("GSTR-3B JSON has the portal sections", async ({ page }) => {
    const res = await page.request.get("/export/gst/gstr3b?fy=2026-27&p=11&format=json");
    expect(res.status()).toBe(200);
    const j = await res.json();
    for (const k of ["gstin", "ret_period", "sup_details", "inter_sup", "itc_elg", "inward_sup"]) expect(j).toHaveProperty(k);
  });

  test("Excel downloads work", async ({ page }) => {
    for (const r of ["gstr1", "gstr3b", "ledger"]) {
      const res = await page.request.get(`/export/gst/${r}?fy=2026-27&p=11`);
      expect(res.status(), r).toBe(200);
      expect(res.headers()["content-type"]).toContain("spreadsheet");
    }
  });

  test("e-invoice JSON for a sale", async ({ page }) => {
    const res = await page.request.get("/gst/einvoice/1.json");
    // 409 when the business has no GSTIN yet; otherwise the IRP schema
    expect([200, 404, 409]).toContain(res.status());
    if (res.status() === 200) {
      const j = await res.json();
      for (const k of ["Version", "TranDtls", "DocDtls", "SellerDtls", "BuyerDtls", "ItemList", "ValDtls"]) expect(j).toHaveProperty(k);
    }
  });
});

test.describe("GST returns are closed to staff", () => {
  test.use({ storageState: STAFF_STATE });

  test("staff are sent away from the pages and refused the downloads", async ({ page }) => {
    await page.goto("/gst");
    await expect(page).not.toHaveURL(/\/gst/);
    expect((await page.request.get("/export/gst/gstr1?format=json")).status()).toBe(403);
    expect((await page.request.get("/gst/einvoice/1.json")).status()).toBe(403);
  });
});

test.describe("signed out", () => {
  test.use({ storageState: { cookies: [], origins: [] } });
  test("downloads need a login", async ({ page }) => {
    const res = await page.request.get("/export/gst/gstr1?format=json", { maxRedirects: 0 });
    expect(res.status()).not.toBe(200);
  });
});
