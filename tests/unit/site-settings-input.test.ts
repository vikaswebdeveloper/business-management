import { describe, expect, it } from "vitest";
import { parseSiteSettings } from "@/lib/site-settings-input";

const from = (o: Record<string, string>) => (k: string) => (k in o ? o[k] : null);

describe("site settings input", () => {
  it("returns only the fields on the form, trimmed", () => {
    const r = parseSiteSettings(from({ name: "  My   Brand ", phone: "+91 90000 12345" }));
    expect(r).toEqual({ ok: true, values: { name: "My Brand", phone: "+91 90000 12345" } });
  });
  it("allows empty fields so they fall back to the defaults", () => {
    expect(parseSiteSettings(from({ email: "", gstin: "", instagram: "" }))).toEqual({ ok: true, values: { email: "", gstin: "", instagram: "" } });
  });
  it("checks the email", () => {
    expect(parseSiteSettings(from({ email: "not-an-email" })).ok).toBe(false);
    expect(parseSiteSettings(from({ email: "Hello@Example.com" }))).toEqual({ ok: true, values: { email: "hello@example.com" } });
  });
  it("cleans and checks the WhatsApp number", () => {
    expect(parseSiteSettings(from({ whatsapp: "+91 98250 00000" }))).toEqual({ ok: true, values: { whatsapp: "919825000000" } });
    expect(parseSiteSettings(from({ whatsapp: "12345" })).ok).toBe(false);
    expect(parseSiteSettings(from({ whatsapp: "98250abc00" })).ok).toBe(false);
  });
  it("upper-cases and checks the GSTIN", () => {
    expect(parseSiteSettings(from({ gstin: "24abcde1234f1z5" }))).toEqual({ ok: true, values: { gstin: "24ABCDE1234F1Z5" } });
    expect(parseSiteSettings(from({ gstin: "24ABC" })).ok).toBe(false);
  });
  it("accepts only https links", () => {
    expect(parseSiteSettings(from({ instagram: "https://instagram.com/shop" })).ok).toBe(true);
    expect(parseSiteSettings(from({ instagram: "http://instagram.com/shop" })).ok).toBe(false);
    expect(parseSiteSettings(from({ x: "javascript:alert(1)" })).ok).toBe(false);
    expect(parseSiteSettings(from({ facebook: "facebook.com/shop" })).ok).toBe(false);
  });
  it("limits lengths", () => {
    expect(parseSiteSettings(from({ tagline: "a".repeat(301) })).ok).toBe(false);
    expect(parseSiteSettings(from({ about: "a".repeat(4000) })).ok).toBe(true);
    expect(parseSiteSettings(from({ about: "a".repeat(4001) })).ok).toBe(false);
  });
  it("keeps paragraphs in the about text", () => {
    const r = parseSiteSettings(from({ about: "One.\r\n\r\nTwo." }));
    expect(r).toEqual({ ok: true, values: { about: "One.\n\nTwo." } });
  });
  it("reads switches only when they were on the form", () => {
    expect(parseSiteSettings(from({ signupsOpen__present: "1", signupsOpen: "on" }))).toEqual({ ok: true, values: { signupsOpen: true } });
    expect(parseSiteSettings(from({ signupsOpen__present: "1" }))).toEqual({ ok: true, values: { signupsOpen: false } });
    expect(parseSiteSettings(from({ name: "X" }))).toEqual({ ok: true, values: { name: "X" } });
  });
});
