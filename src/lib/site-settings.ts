import { cacheLife, cacheTag } from "next/cache";
import { rawDb } from "@/lib/db-raw";
import { SITE } from "@/lib/site";

// Website details set by the platform owner on Platform > Site settings. Every public page, the footer and the
// emails read them through getSiteInfo(). Anything not set yet falls back to the defaults in site.ts / .env.

export const SITE_INFO_TAG = "site-info";

export type SiteInfo = {
  /** brand shown in the navbar, footer, page titles and emails */
  name: string;
  tagline: string;
  /** short description under the logo in the footer and in search results */
  description: string;
  /** legal name of the company running the service, for the legal and privacy pages */
  legalName: string;
  gstin: string;
  /** short place shown in the footer, e.g. "Surat, Gujarat, India" */
  location: string;
  address: string;
  email: string;
  phone: string;
  /** digits only with country code, e.g. 919825000000 */
  whatsapp: string;
  hours: string;
  /** the story on the About page; blank lines separate paragraphs */
  about: string;
  facebook: string;
  instagram: string;
  youtube: string;
  linkedin: string;
  x: string;
  /** a short notice shown at the top of every public page; empty hides it */
  announcement: string;
  /** new customers may sign up */
  signupsOpen: boolean;
  /** the demo login is shown on the login page and can be used */
  demoEnabled: boolean;
};

export const SITE_DEFAULTS: SiteInfo = {
  name: SITE.name,
  tagline: SITE.tagline,
  description: SITE.description,
  legalName: SITE.name,
  gstin: "",
  location: SITE.location,
  address: SITE.address,
  email: SITE.email,
  phone: SITE.phone,
  whatsapp: SITE.whatsapp,
  hours: SITE.hours,
  about: "",
  facebook: "",
  instagram: "",
  youtube: "",
  linkedin: "",
  x: "",
  announcement: "",
  signupsOpen: true,
  demoEnabled: true,
};

export const SITE_KEYS = Object.keys(SITE_DEFAULTS) as (keyof SiteInfo)[];
export const BOOLEAN_KEYS = new Set<keyof SiteInfo>(["signupsOpen", "demoEnabled"]);

export function mergeSiteInfo(rows: { key: string; value: string }[]): SiteInfo {
  const out: Record<string, string | boolean> = { ...SITE_DEFAULTS };
  for (const r of rows) {
    const k = r.key as keyof SiteInfo;
    if (!(k in SITE_DEFAULTS)) continue;
    if (BOOLEAN_KEYS.has(k)) out[k] = r.value === "true";
    else if (r.value.trim() !== "") out[k] = r.value; // a cleared text field goes back to the default
  }
  return out as SiteInfo;
}

/** Cached; saving on the settings page refreshes it at once (updateTag(SITE_INFO_TAG)). */
export async function getSiteInfo(): Promise<SiteInfo> {
  "use cache";
  cacheTag(SITE_INFO_TAG);
  cacheLife("hours");
  try {
    return mergeSiteInfo(await rawDb.siteSetting.findMany());
  } catch {
    // the table is missing (migration not applied yet) or the database is unreachable: show the defaults
    return SITE_DEFAULTS;
  }
}

/** Writes the given keys. Call updateTag(SITE_INFO_TAG) afterwards (from the server action). */
export async function saveSiteInfo(values: Partial<Record<keyof SiteInfo, string | boolean>>): Promise<void> {
  const entries = Object.entries(values).filter(([k]) => k in SITE_DEFAULTS) as [keyof SiteInfo, string | boolean][];
  await rawDb.$transaction(
    entries.map(([key, v]) => {
      const value = typeof v === "boolean" ? String(v) : v.trim();
      return rawDb.siteSetting.upsert({ where: { key }, create: { key, value }, update: { value } });
    }),
  );
}

/** wa.me link for the WhatsApp number, or null when none is set */
export function whatsappLink(info: Pick<SiteInfo, "whatsapp">, text?: string): string | null {
  const digits = info.whatsapp.replace(/\D/g, "");
  if (!digits) return null;
  return `https://wa.me/${digits}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}

export const SIGNUPS_CLOSED = "Sign-ups are closed at the moment. Please contact us.";
export const DEMO_OFF = "The demo account is switched off.";
