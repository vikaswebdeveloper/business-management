import type { SiteInfo } from "@/lib/site-settings";

// Checks what the platform owner typed on Site settings. Pure, so it can be unit tested.
// Empty text fields are allowed: they fall back to the defaults.

export const URL_KEYS = ["facebook", "instagram", "youtube", "linkedin", "x"] as const;
const LABELS: Record<keyof SiteInfo, string> = {
  name: "Brand name",
  tagline: "Tagline",
  description: "Description",
  legalName: "Legal name",
  gstin: "GSTIN",
  location: "Location",
  address: "Address",
  email: "Email",
  phone: "Phone",
  whatsapp: "WhatsApp number",
  hours: "Working hours",
  about: "About text",
  facebook: "Facebook link",
  instagram: "Instagram link",
  youtube: "YouTube link",
  linkedin: "LinkedIn link",
  x: "X link",
  announcement: "Announcement",
  signupsOpen: "Sign-ups",
  demoEnabled: "Demo account",
};
const SITE_KEYS = Object.keys(LABELS) as (keyof SiteInfo)[];
const BOOLEAN_KEYS = new Set<keyof SiteInfo>(["signupsOpen", "demoEnabled"]);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const GSTIN_RE = /^[0-9]{2}[A-Z0-9]{10}[0-9A-Z]{3}$/;

export type SiteInput = Partial<Record<keyof SiteInfo, string | boolean>>;

/**
 * Reads the submitted fields. Only keys present in the form are returned, so each section can be saved on its
 * own. Switches are sent as "on" when ticked, and a hidden "<key>__present" field marks that the switch was on the form.
 */
export function parseSiteSettings(get: (key: string) => string | null): { ok: true; values: SiteInput } | { ok: false; error: string } {
  const values: SiteInput = {};
  for (const key of SITE_KEYS) {
    if (BOOLEAN_KEYS.has(key)) {
      if (get(`${key}__present`) !== null) values[key] = get(key) === "on" || get(key) === "true";
      continue;
    }
    const raw = get(key);
    if (raw === null) continue;
    let v = key === "about" ? raw.replace(/\r\n/g, "\n").trim() : raw.replace(/\s+/g, " ").trim();
    const max = key === "about" ? 4000 : 300;
    if (v.length > max) return { ok: false, error: `${LABELS[key]} can be at most ${max} characters` };
    if (v) {
      if (key === "email") {
        v = v.toLowerCase();
        if (!EMAIL_RE.test(v)) return { ok: false, error: "Enter a valid email address" };
      }
      if (key === "whatsapp") {
        v = v.replace(/[\s+-]/g, "");
        if (!/^\d{10,15}$/.test(v)) return { ok: false, error: "The WhatsApp number must be 10 to 15 digits, with the country code (for example 919825000000)" };
      }
      if (key === "gstin") {
        v = v.toUpperCase();
        if (!GSTIN_RE.test(v)) return { ok: false, error: "The GSTIN is not valid. It has 15 letters and numbers, for example 24ABCDE1234F1Z5" };
      }
      if ((URL_KEYS as readonly string[]).includes(key)) {
        let ok = false;
        try {
          const u = new URL(v);
          ok = u.protocol === "https:" && !!u.hostname.includes(".");
        } catch {
          ok = false;
        }
        if (!ok) return { ok: false, error: `${LABELS[key]} must be a full web address starting with https://` };
      }
    }
    values[key] = v;
  }
  return { ok: true, values };
}
