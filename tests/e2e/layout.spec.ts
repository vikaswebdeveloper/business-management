import { expect, test } from "@playwright/test";

const PAGES = [
  "/dashboard",
  "/incoming",
  "/outgoing",
  "/stock",
  "/prices",
  "/routes",
  "/payments",
  "/returns",
  "/returns?tab=adjustments",
  "/ledger",
  "/ledger/1",
  "/ageing",
  "/expenses",
  "/staff",
  "/profit-loss",
  "/activity",
  "/settings",
  "/settings?tab=lists",
  "/settings?tab=items",
  "/settings?tab=clients",
  "/settings?tab=users",
  "/account",
];

for (const width of [768, 1024, 1280, 1440]) {
  test(`no overflow at ${width}px`, async ({ page }) => {
    test.setTimeout(180_000); // 22 pages, each waited on until fully loaded
    await page.setViewportSize({ width, height: 900 });
    const problems: string[] = [];
    for (const p of PAGES) {
      await page.goto(p, { waitUntil: "networkidle" });
      const over = await page.evaluate(() => ({
        page: document.documentElement.scrollWidth - window.innerWidth,
        wraps: [...document.querySelectorAll<HTMLElement>(".overflow-x-auto")]
          .filter((el) => el.scrollWidth > el.clientWidth + 1)
          .map((el) => el.className.slice(0, 40)),
      }));
      if (over.page > 0) problems.push(`${p} page overflow ${over.page}`);
      if (over.wraps.length) problems.push(`${p} table overflow`);
    }
    expect(problems).toEqual([]);
  });

  test(`header controls on one row at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/outgoing", { waitUntil: "networkidle" });
    const targets = [
      page.getByLabel("Period"),
      page.getByLabel("From date"),
      page.getByLabel("To date"),
      page.getByRole("button", { name: "New entry" }),
    ];
    const ys: number[] = [];
    for (const l of targets) {
      const b = (await l.boundingBox())!;
      ys.push(b.y + b.height / 2);
    }
    expect(Math.max(...ys) - Math.min(...ys)).toBeLessThan(6);
  });
}

for (const width of [1280, 1440]) {
  test(`filter bar on one row at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    for (const p of ["/outgoing", "/payments", "/incoming"]) {
      await page.goto(p, { waitUntil: "networkidle" });
      const bar = page.locator("div.rounded-2xl.border.bg-card").first();
      const h = (await bar.boundingBox())!.height;
      expect(h, `${p} filter bar height`).toBeLessThan(70);
    }
  });
}
