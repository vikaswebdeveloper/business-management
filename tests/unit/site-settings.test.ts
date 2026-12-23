import { describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {} }));
vi.mock("@/lib/db-raw", () => ({ rawDb: {} }));

const { mergeSiteInfo, SITE_DEFAULTS, whatsappLink } = await import("@/lib/site-settings");

describe("site settings", () => {
  it("uses the defaults when nothing is saved", () => {
    expect(mergeSiteInfo([])).toEqual(SITE_DEFAULTS);
  });

  it("saved text replaces the default, and a cleared field goes back to it", () => {
    const info = mergeSiteInfo([
      { key: "name", value: "Shree Books" },
      { key: "email", value: "   " },
      { key: "about", value: "First.\n\nSecond." },
    ]);
    expect(info.name).toBe("Shree Books");
    expect(info.email).toBe(SITE_DEFAULTS.email);
    expect(info.about).toBe("First.\n\nSecond.");
  });

  it("reads switches as true or false and ignores unknown keys", () => {
    const info = mergeSiteInfo([
      { key: "signupsOpen", value: "false" },
      { key: "demoEnabled", value: "true" },
      { key: "nope", value: "x" },
    ]);
    expect(info.signupsOpen).toBe(false);
    expect(info.demoEnabled).toBe(true);
    expect("nope" in info).toBe(false);
  });

  it("builds a WhatsApp link only when a number is set", () => {
    expect(whatsappLink({ whatsapp: "+91 98250 00000" }, "Hi there")).toBe("https://wa.me/919825000000?text=Hi%20there");
    expect(whatsappLink({ whatsapp: "" })).toBeNull();
  });
});
