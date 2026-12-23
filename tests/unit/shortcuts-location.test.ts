import { describe, expect, it } from "vitest";
import { fuzzyMatch, keyForHref, matchShortcut, shortcutsFor } from "@/lib/shortcuts";
import { locOptions, matchesLoc } from "@/lib/location-filter";

const key = (k: string, o: Partial<{ code: string; altKey: boolean; ctrlKey: boolean; shiftKey: boolean }> = {}) => ({
  key: k,
  code: o.code,
  altKey: !!o.altKey,
  ctrlKey: !!o.ctrlKey,
  metaKey: false,
  shiftKey: !!o.shiftKey,
});

describe("shortcuts", () => {
  it("F keys and Alt letters map to their pages", () => {
    expect(matchShortcut(key("F8"))?.href).toBe("/outgoing?new=sale");
    expect(matchShortcut(key("F9"))?.href).toBe("/incoming?new=purchase");
    expect(matchShortcut(key("ß", { code: "KeyS", altKey: true }))?.href).toBe("/outgoing");
    expect(matchShortcut(key("F8", { ctrlKey: true }))).toBeUndefined();
    expect(matchShortcut(key("s"))).toBeUndefined();
  });
  it("staff do not get owner pages", () => {
    const staff = shortcutsFor(false);
    expect(matchShortcut(key("d", { code: "KeyD", altKey: true }), staff)).toBeUndefined();
    expect(matchShortcut(key("p", { code: "KeyP", altKey: true }), staff)?.href).toBe("/incoming");
  });
  it("sidebar hints and fuzzy search", () => {
    expect(keyForHref("/outgoing")).toBe("Alt+S");
    expect(keyForHref("/settings")).toBeUndefined();
    expect(fuzzyMatch("prf ls", "Profit & Loss")).toBe(true);
    expect(fuzzyMatch("stock", "Sales")).toBe(false);
  });
});

describe("location filter", () => {
  const places = [
    { city: "Surat", state: "Gujarat" },
    { city: "surat ", state: null, stateCode: "24" },
    { city: "Mumbai", state: null, stateCode: "27" },
    { city: null, state: "Rajasthan" },
  ];
  it("lists each city once, then whole states", () => {
    expect(locOptions(places)).toEqual([
      { value: "Mumbai", label: "Mumbai, Maharashtra" },
      { value: "Surat", label: "Surat, Gujarat" },
      { value: "state:Gujarat", label: "All of Gujarat" },
      { value: "state:Maharashtra", label: "All of Maharashtra" },
      { value: "state:Rajasthan", label: "All of Rajasthan" },
    ]);
  });
  it("matches by city or by state", () => {
    expect(matchesLoc(places[1], "Surat")).toBe(true);
    expect(matchesLoc(places[2], "state:Maharashtra")).toBe(true);
    expect(matchesLoc(places[0], "state:Maharashtra")).toBe(false);
    expect(matchesLoc(places[3], undefined)).toBe(true);
  });
});
