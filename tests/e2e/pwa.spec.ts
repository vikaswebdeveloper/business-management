import { expect, test } from "@playwright/test";

test.use({ storageState: { cookies: [], origins: [] } });

test("manifest, icons, service worker and offline page load without login", async ({ request }) => {
  const m = await request.get("/manifest.webmanifest");
  expect(m.status()).toBe(200);
  expect((await m.json()).name).toBe("Business Manager");
  for (const p of ["/icons/icon-192.png", "/icons/icon-512.png", "/icons/maskable-512.png", "/sw.js", "/offline.html"]) {
    expect((await request.get(p)).status(), p).toBe(200);
  }
});

test("service worker registers", async ({ page }) => {
  await page.goto("/login");
  const scope = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope);
  expect(scope).toMatch(/\/$/);
});
