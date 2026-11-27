import { expect, test } from "@playwright/test";

const PUBLIC = [
  { path: "/", h1: /accounts do themselves/i, title: /Business Manager/ },
  { path: "/features", h1: /Simple to use every day/i, title: /Features/ },
  { path: "/about", h1: /Accounting for transport businesses/i, title: /About us/ },
  { path: "/contact", h1: /hear from you/i, title: /Contact us/ },
  { path: "/privacy", h1: /Privacy policy/i, title: /Privacy policy/ },
  { path: "/legal", h1: /Terms of use/i, title: /Terms & legal/ },
];

test.describe("public website (signed out)", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  for (const p of PUBLIC) {
    test(`${p.path} opens without login and has the navbar and footer`, async ({ page }) => {
      const res = await page.goto(p.path);
      expect(res?.status()).toBe(200);
      await expect(page).not.toHaveURL(/\/login/);
      await expect(page.locator("h1").first()).toHaveText(p.h1);
      await expect(page).toHaveTitle(p.title);
      const nav = page.getByRole("navigation", { name: "Main" });
      for (const l of ["Home", "Features", "About", "Contact"]) await expect(nav.getByRole("link", { name: l })).toBeVisible();
      await expect(page.getByRole("link", { name: "Log in" }).first()).toBeVisible();
      const footer = page.locator("footer");
      await expect(footer.getByRole("link", { name: "Privacy policy" })).toBeVisible();
      await expect(footer.getByRole("link", { name: "Terms & legal" })).toBeVisible();
      await expect(footer).toContainText("All rights reserved");
    });
  }

  test("the current page is marked in the navbar", async ({ page }) => {
    await page.goto("/about");
    await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "About" })).toHaveAttribute("aria-current", "page");
  });

  test("navbar and footer links go to the right pages", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Features" }).click();
    await expect(page).toHaveURL(/\/features$/);
    await page.locator("footer").getByRole("link", { name: "Privacy policy" }).click();
    await expect(page).toHaveURL(/\/privacy$/);
    await page.locator("footer").getByRole("link", { name: "Terms & legal" }).click();
    await expect(page).toHaveURL(/\/legal$/);
    await page.getByRole("link", { name: /Business Manager home/ }).first().click();
    await expect(page).toHaveURL(/\/$/);
  });

  test("home: the Log in button leads to the login page, which links back home", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: /Log in to your account/ }).click();
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible(); // same navbar on the login page
    await page.getByRole("link", { name: /Back to home/ }).click();
    await expect(page).toHaveURL(/\/$/);
  });

  test("home has the main sections", async ({ page }) => {
    await page.goto("/");
    for (const t of [/Everything a transport business needs/, /From the road to the report/, /Know which truck carried what/, /Built to keep your business data safe/, /Ready to simplify your accounts/]) {
      await expect(page.getByRole("heading", { name: t })).toBeVisible();
    }
    await page.getByRole("link", { name: "How it works" }).first().click();
    await expect(page).toHaveURL(/#how-it-works/);
  });

  test("contact form checks its fields and never posts to the server", async ({ page }) => {
    const posts: string[] = [];
    page.on("request", (r) => {
      if (r.method() === "POST") posts.push(r.url());
    });
    await page.goto("/contact");
    await page.getByRole("button", { name: "Send message" }).click();
    await expect(page.locator("p[role=alert]")).toContainText("name and a message");
    expect(posts).toEqual([]);
    await expect(page.getByRole("link", { name: /@/ }).first()).toHaveAttribute("href", /^mailto:/);
  });

  test("FAQ items open and close", async ({ page }) => {
    await page.goto("/contact");
    const first = page.locator("details").first();
    await expect(first).not.toHaveAttribute("open", "");
    await first.locator("summary").click();
    await expect(first).toHaveAttribute("open", "");
  });

  test("privacy and legal pages have numbered sections and an anchor menu", async ({ page }) => {
    for (const p of ["/privacy", "/legal"]) {
      await page.goto(p);
      expect(await page.locator("section[id^='s']").count()).toBeGreaterThanOrEqual(8);
      await expect(page.getByRole("navigation", { name: "On this page" })).toBeVisible();
    }
    await page.goto("/privacy");
    await expect(page.getByText("not legal advice")).toBeVisible();
  });

  test("search engines: sitemap lists the public pages, robots allows only them", async ({ request }) => {
    const sitemap = await (await request.get("/sitemap.xml")).text();
    for (const p of ["/features", "/about", "/contact", "/privacy", "/legal"]) expect(sitemap).toContain(p);
    expect(sitemap).not.toContain("/dashboard");
    const robots = await (await request.get("/robots.txt")).text();
    expect(robots).toContain("Disallow: /");
    expect(robots).toContain("Allow: /about");
  });

  test("public pages can be indexed, the login and the app cannot", async ({ request }) => {
    expect(await (await request.get("/about")).text()).toMatch(/<meta name="robots" content="index, follow"/);
    expect(await (await request.get("/login")).text()).toMatch(/<meta name="robots" content="noindex/);
  });

  test("theme toggle works on the public site and persists", async ({ page }) => {
    await page.goto("/about");
    const html = page.locator("html");
    const was = await html.evaluate((el) => el.classList.contains("dark"));
    await page.getByRole("button", { name: "Toggle theme" }).click();
    await expect.poll(() => html.evaluate((el) => el.classList.contains("dark"))).toBe(!was);
    await page.goto("/features");
    expect(await html.evaluate((el) => el.classList.contains("dark"))).toBe(!was);
    await page.getByRole("button", { name: "Toggle theme" }).click();
  });

  test("dark mode shows dark surfaces, not white", async ({ page }) => {
    await page.goto("/features");
    await page.evaluate(() => document.documentElement.classList.add("dark"));
    const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    const [r, g, b] = bg.match(/\d+(\.\d+)?/g)!.map(Number);
    expect((r + g + b) / 3).toBeLessThan(80);
    await page.evaluate(() => document.documentElement.classList.remove("dark"));
  });

  test("an unknown address does not reveal anything: signed-out visitors are sent to the login", async ({ page }) => {
    await page.goto("/pricing-that-does-not-exist");
    await expect(page).toHaveURL(/\/login\?next=/);
  });

  for (const width of [390, 768, 1280, 1440]) {
    test(`no sideways scrolling at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      const bad: string[] = [];
      for (const p of ["/", "/features", "/about", "/contact", "/privacy", "/legal", "/login"]) {
        await page.goto(p, { waitUntil: "networkidle" });
        const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        if (over > 0) bad.push(`${p} +${over}`);
      }
      expect(bad).toEqual([]);
    });
  }

  test("phone menu opens, lists the pages and navigates", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto("/");
    await expect(page.getByRole("navigation", { name: "Main" })).toBeHidden();
    await page.getByRole("button", { name: "Open menu" }).click();
    const sheet = page.getByRole("dialog");
    for (const l of ["Home", "Features", "About", "Contact"]) await expect(sheet.getByRole("link", { name: l, exact: true })).toBeVisible();
    await expect(sheet.getByRole("link", { name: "Log in" })).toBeVisible();
    await sheet.getByRole("link", { name: "About", exact: true }).click();
    await expect(page).toHaveURL(/\/about$/);
  });
});

test.describe("public website (signed in)", () => {
  test("the navbar offers Open app instead of Log in, and it opens the dashboard", async ({ page }) => {
    await page.goto("/");
    const open = page.getByRole("link", { name: /Open app/ }).first();
    await expect(open).toBeVisible();
    await open.click();
    await expect(page).toHaveURL(/\/dashboard$/);
  });

  test("signed-in people are sent past the login page", async ({ page }) => {
    await page.goto("/login");
    await expect(page).toHaveURL(/\/dashboard$/);
  });
});
