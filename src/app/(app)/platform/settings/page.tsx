import { Suspense } from "react";
import type { Metadata } from "next";
import { rawDb } from "@/lib/db-raw";
import { requirePlatform } from "@/lib/auth";
import { fresh } from "@/lib/request";
import { SITE_DEFAULTS, type SiteInfo } from "@/lib/site-settings";
import { PageHeader, Panel } from "@/components/layout/page";
import { Loading } from "@/components/layout/loading";
import { SiteForm, type SiteFieldSpec } from "./site-form";

export const metadata: Metadata = { title: "Site settings" };

type Spec = Omit<SiteFieldSpec, "value" | "placeholder"> & { key: keyof SiteInfo; placeholder?: string };

const SECTIONS: { id: string; title: string; description: string; fields: Spec[] }[] = [
  {
    id: "brand",
    title: "Brand",
    description: "The name and words shown in the navbar, the footer, page titles and emails.",
    fields: [
      { key: "name", label: "Brand name" },
      { key: "tagline", label: "Tagline", hint: "One short line, used in the browser tab of the home page" },
      { key: "description", label: "Description", kind: "textarea", full: true, hint: "Shown under the logo in the footer and in search results" },
    ],
  },
  {
    id: "contact",
    title: "Company and contact",
    description: "Shown in the footer and on the About, Support, Privacy and Terms pages.",
    fields: [
      { key: "legalName", label: "Legal name of the company" },
      { key: "gstin", label: "GSTIN", hint: "Optional" },
      { key: "email", label: "Support email", kind: "email" },
      { key: "phone", label: "Phone", kind: "tel" },
      { key: "whatsapp", label: "WhatsApp number", hint: "With the country code, digits only, for example 919825000000" },
      { key: "hours", label: "Working hours" },
      { key: "location", label: "Location", hint: "Short, for the footer, for example Surat, Gujarat, India" },
      { key: "address", label: "Full address", full: true },
    ],
  },
  {
    id: "about",
    title: "About page",
    description: "Your story, shown on the About page. Leave a blank line between paragraphs.",
    fields: [{ key: "about", label: "About text", kind: "textarea", full: true, placeholder: "Leave empty to show the standard text" }],
  },
  {
    id: "social",
    title: "Social links",
    description: "Shown as icons in the footer. Leave a field empty to hide that icon.",
    fields: [
      { key: "facebook", label: "Facebook", kind: "url", placeholder: "https://facebook.com/..." },
      { key: "instagram", label: "Instagram", kind: "url", placeholder: "https://instagram.com/..." },
      { key: "youtube", label: "YouTube", kind: "url", placeholder: "https://youtube.com/..." },
      { key: "linkedin", label: "LinkedIn", kind: "url", placeholder: "https://linkedin.com/company/..." },
      { key: "x", label: "X (Twitter)", kind: "url", placeholder: "https://x.com/..." },
    ],
  },
  {
    id: "website",
    title: "Website",
    description: "A notice for visitors, and what new visitors can do.",
    fields: [
      { key: "announcement", label: "Announcement", full: true, placeholder: "For example: New year offer, 2 months free on yearly plans", hint: "Shown at the top of every public page. Leave empty to hide it." },
      { key: "signupsOpen", label: "Allow new sign-ups", kind: "switch", hint: "When off, the sign-up form is closed and visitors are asked to contact you." },
      { key: "demoEnabled", label: "Demo account", kind: "switch", hint: "Shows the demo login on the login page and lets visitors use it." },
    ],
  },
];

export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  await fresh();
  await requirePlatform();
  // the saved values themselves, not the cached copy the website uses
  const rows = await rawDb.siteSetting.findMany();
  const saved = new Map(rows.map((r) => [r.key, r.value]));
  return (
    <>
      <PageHeader
        title="Site settings"
        description="Details of your company and website. The public pages, the footer and the emails show them as soon as you save. Empty fields use the standard text shown in grey."
      />
      <div className="grid gap-5">
        {SECTIONS.map((s) => (
          <Panel key={s.id} title={s.title} description={s.description}>
            <SiteForm
              section={s.id}
              fields={s.fields.map((f) => {
                const def = SITE_DEFAULTS[f.key];
                const value = saved.get(f.key) ?? (typeof def === "boolean" ? String(def) : "");
                return { ...f, value, placeholder: f.placeholder ?? (typeof def === "string" ? def : "") };
              })}
            />
          </Panel>
        ))}
      </div>
    </>
  );
}
