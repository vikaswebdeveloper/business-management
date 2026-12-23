import { expect, test } from "@playwright/test";

const PUBLIC = [
  { path: "/", h1: /accounts do themselves/i, title: /Business Manager/ },
  { path: "/features", h1: /Simple to use every day/i, title: /Features/ },
  { path: "/about", h1: /Running a business should not need an accountant/i, title: /About us/ },
  { path: "/getting-started", h1: /Your first day, in six steps/i, title: /Getting started/ },
  { path: "/help", h1: /Help and frequently asked questions/i, title: /Help and FAQ/ },
  { path: "/whats-new", h1: /Updates and improvements/i, title: /What's new/ },
  { path: "/security", h1: /accounts are private/i, title: /Security/ },
  { path: "/support", h1: /Help when you need it/i, title: /Support/ },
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
      for (const l of ["Features", "Getting started", "Help", "About"]) await expect(nav.getByRole("link", { name: l })).toBeVisible();
      await expect(page.getByRole("link", { name: "Log in" }).first()).toBeVisible();
      const footer = page.locator("footer");
      await expect(footer.getByRole("link", { name: "Privacy policy" })).toBeVisible();
      await expect(footer.getByRole("link", { name: "Terms & legal" })).toBeVisible();
      await expect(footer).toContainText("All rights reserved");
    });
  }

  test("the navbar has no Home link; the logo and the name go home", async ({ page }) => {
    await page.goto("/about");
    await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Home", exact: true })).toHaveCount(0);
    const logo = page.locator("header").getByRole("link", { name: /Business Manager home/ });
    await expect(logo).toHaveAttribute("href", "/");
    await logo.click();
    await expect(page).toHaveURL(/\/$/);
  });

  test("the logo on the login page goes home", async ({ page }) => {
    await page.goto("/login");
    await page.locator("main").getByRole("link", { name: "Business Manager home" }).click();
    await expect(page).toHaveURL(/\/$/);
  });

  test("the navbar has three parts: logo left, links in the middle, toggle and login right", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/about");
    const bar = page.locator("header [data-scrolled]");
    const b = (await bar.boundingBox())!;
    const logo = (await page.locator("header").getByRole("link", { name: /Business Manager home/ }).boundingBox())!;
    const nav = (await page.getByRole("navigation", { name: "Main" }).boundingBox())!;
    const toggle = (await page.getByRole("button", { name: "Toggle theme" }).boundingBox())!;
    const login = (await page.locator("header").getByRole("link", { name: "Log in" }).boundingBox())!;
    expect(logo.x).toBeLessThan(b.x + 60);
    expect(Math.abs(nav.x + nav.width / 2 - (b.x + b.width / 2))).toBeLessThan(4); // links are centred
    expect(toggle.x).toBeGreaterThan(nav.x + nav.width);
    expect(login.x).toBeGreaterThan(toggle.x);
    expect(login.x + login.width).toBeGreaterThan(b.x + b.width - 60);
  });

  test("the navbar floats, stays on screen and gets compact when you scroll", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/features", { waitUntil: "networkidle" });
    const bar = page.locator("header [data-scrolled]");
    await expect(bar).toHaveAttribute("data-scrolled", "false");
    const top = (await bar.boundingBox())!;
    expect(top.y).toBeGreaterThan(4); // it floats, it does not touch the edge
    await page.evaluate(() => window.scrollTo(0, 900));
    await expect(bar).toHaveAttribute("data-scrolled", "true");
    await expect.poll(async () => (await bar.boundingBox())!.height).toBeLessThan(top.height - 4);
    expect((await bar.boundingBox())!.y).toBeGreaterThan(0);
    expect(await bar.evaluate((el) => getComputedStyle(el).animationName)).toBe("nav-in");
  });

  test("every public page has the same fixed background and no section bands", async ({ page }) => {
    for (const p of ["/", "/features", "/getting-started", "/help", "/whats-new", "/security", "/support", "/about", "/privacy", "/legal"]) {
      await page.goto(p);
      const back = page.locator("[data-site-backdrop]");
      await expect(back, p).toHaveCount(1);
      expect(await back.evaluate((el) => getComputedStyle(el).position), p).toBe("fixed");
      // no full-width tinted bands that would break the background between sections
      const bands = await page.evaluate(() =>
        [...document.querySelectorAll("main section")].filter((el) => el.className.includes("bg-card/60")).length,
      );
      expect(bands, p).toBe(0);
    }
  });

  test("features, about, help and support have their decorations", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/features");
    await expect(page.getByRole("navigation", { name: "Feature groups" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Before and after" })).toBeVisible();
    await page.goto("/about");
    await expect(page.getByRole("heading", { name: /Made for everyone in the business/ })).toBeVisible();
    await expect(page.getByText("Our promise is simple")).toBeVisible();
    await page.goto("/help");
    await expect(page.getByRole("navigation", { name: "Help topics" })).toBeVisible();
    await page.goto("/support");
    await expect(page.getByRole("heading", { name: /Locked out or forgot a password/ })).toBeVisible();
  });

  test("getting started lists six steps and the daily routine", async ({ page }) => {
    await page.goto("/getting-started");
    await expect(page.getByText(/^STEP \d$/)).toHaveCount(6);
    await expect(page.getByRole("heading", { name: /Five small habits/ })).toBeVisible();
  });

  test("what's new lists releases newest first", async ({ page }) => {
    await page.goto("/whats-new");
    const versions = await page.locator("main ol > li span").filter({ hasText: /^Version/ }).allTextContents();
    expect(versions.length).toBeGreaterThanOrEqual(5);
    expect(versions[0]).toBe("Version 1.1");
    await expect(page.getByText("Latest", { exact: true })).toBeVisible();
  });

  test("security page explains the protections", async ({ page }) => {
    await page.goto("/security");
    await expect(page.getByRole("heading", { name: "Eight layers of protection" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Found a problem?" })).toBeVisible();
  });

  test("the old contact address goes to support", async ({ page }) => {
    await page.goto("/contact");
    await expect(page).toHaveURL(/\/support$/);
  });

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
    await page.locator("header").getByRole("link", { name: "Log in" }).first().click();
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible(); // same navbar on the login page
    await page.getByRole("link", { name: /Back to home/ }).click();
    await expect(page).toHaveURL(/\/$/);
  });

  test("home has the main sections", async ({ page }) => {
    await page.goto("/");
    for (const t of [/Everything for the daily work of a business/, /Up and running in three steps/, /See every order and what is still pending/, /Built to keep your business data safe/, /Ready to simplify your business/]) {
      await expect(page.getByRole("heading", { name: t })).toBeVisible();
    }
    await page.getByRole("link", { name: "See how it works" }).click();
    await expect(page).toHaveURL(/#how-it-works/);
    // nothing on the public site is about trucks any more
    for (const path of ["/", "/features", "/about", "/getting-started", "/pricing"]) {
      await page.goto(path);
      await expect(page.locator("main")).not.toContainText(/truck/i);
    }
  });

  test("FAQ items open and close", async ({ page }) => {
    await page.goto("/help");
    const first = page.locator("details").first();
    await expect(first).not.toHaveAttribute("open", "");
    await first.locator("summary").click();
    await expect(first).toHaveAttribute("open", "");
    expect(await page.locator("details").count()).toBeGreaterThanOrEqual(15);
  });

  test("support page shows how to reach us", async ({ page }) => {
    await page.goto("/support");
    await expect(page.getByRole("link", { name: /@/ }).first()).toHaveAttribute("href", /^mailto:/);
    await expect(page.getByRole("link", { name: "Message us" })).toHaveAttribute("href", /^https:\/\/wa\.me\//);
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
    for (const p of ["/features", "/getting-started", "/help", "/whats-new", "/security", "/support", "/about", "/privacy", "/legal"]) expect(sitemap).toContain(p);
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
      for (const p of ["/", "/features", "/getting-started", "/help", "/whats-new", "/security", "/support", "/about", "/privacy", "/legal", "/login"]) {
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
    for (const l of ["Features", "Getting started", "Help", "About"]) await expect(sheet.getByRole("link", { name: l, exact: true })).toBeVisible();
    await expect(sheet.getByRole("link", { name: "Log in" })).toBeVisible();
    await sheet.getByRole("link", { name: "About", exact: true }).click();
    await expect(page).toHaveURL(/\/about$/);
  });
});

test.describe("public website (signed in)", () => {
  test("the navbar offers Dashboard instead of Log in, and it opens the dashboard", async ({ page }) => {
    await page.goto("/");
    const open = page.getByRole("link", { name: /^Dashboard/  }).first();
    await expect(open).toBeVisible();
    await open.click();
    await expect(page).toHaveURL(/\/dashboard$/);
  });

  test("signed-in people are sent past the login page", async ({ page }) => {
    await page.goto("/login");
    await expect(page).toHaveURL(/\/dashboard$/);
  });
});
