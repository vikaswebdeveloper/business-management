import Link from "next/link";
import { Clock, Mail, MapPin, MessageCircle, Phone, ShieldCheck } from "lucide-react";
import { Logo } from "@/components/site/navbar";
import { CurrentYear } from "@/components/layout/current-year";
import { getSiteInfo, whatsappLink, type SiteInfo } from "@/lib/site-settings";

const SOCIAL: { key: keyof SiteInfo; label: string }[] = [
  { key: "facebook", label: "Facebook" },
  { key: "instagram", label: "Instagram" },
  { key: "youtube", label: "YouTube" },
  { key: "linkedin", label: "LinkedIn" },
  { key: "x", label: "X" },
];

/** only http(s) links are shown, so a typo cannot turn into a script link */
const safeUrl = (v: string) => (/^https?:\/\//i.test(v) ? v : null);

const COLUMNS = [
  {
    title: "Product",
    links: [
      { href: "/features", label: "Features" },
      { href: "/getting-started", label: "Getting started" },
      { href: "/#how-it-works", label: "How it works" },
      { href: "/whats-new", label: "What's new" },
      { href: "/login", label: "Log in" },
    ],
  },
  {
    title: "Company",
    links: [
      { href: "/about", label: "About us" },
      { href: "/help", label: "Help and FAQ" },
      { href: "/support", label: "Support" },
    ],
  },
  {
    title: "Legal",
    links: [
      { href: "/security", label: "Security" },
      { href: "/privacy", label: "Privacy policy" },
      { href: "/legal", label: "Terms & legal" },
    ],
  },
];

export async function SiteFooter() {
  const info = await getSiteInfo();
  const wa = whatsappLink(info, `Hello, I have a question about ${info.name}.`);
  const social = SOCIAL.map((s) => ({ ...s, href: safeUrl(String(info[s.key])) })).filter((s) => s.href);
  return (
    <footer className="mt-auto border-t border-border/70 bg-card">
      <div className="mx-auto grid w-full max-w-6xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-[minmax(0,1.5fr)_repeat(3,minmax(0,1fr))]">
        <div>
          <Logo name={info.name} />
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-muted-foreground">{info.description}</p>
          <ul className="mt-5 grid gap-2 text-sm text-muted-foreground" data-footer-contact>
            <li className="flex items-start gap-2">
              <MapPin className="mt-0.5 size-4 shrink-0 text-primary" />
              <span>
                {info.location}
                {info.address && info.address !== info.location && <span className="block text-xs">{info.address}</span>}
              </span>
            </li>
            <li className="flex items-center gap-2">
              <Mail className="size-4 shrink-0 text-primary" />
              <a href={`mailto:${info.email}`} className="break-all hover:text-primary">
                {info.email}
              </a>
            </li>
            <li className="flex items-center gap-2">
              <Phone className="size-4 shrink-0 text-primary" />
              <a href={`tel:${info.phone.replace(/[^\d+]/g, "")}`} className="hover:text-primary">
                {info.phone}
              </a>
            </li>
            {wa && (
              <li className="flex items-center gap-2">
                <MessageCircle className="size-4 shrink-0 text-primary" />
                <a href={wa} target="_blank" rel="noopener noreferrer" className="hover:text-primary">
                  WhatsApp us
                </a>
              </li>
            )}
            {info.hours && (
              <li className="flex items-start gap-2">
                <Clock className="mt-0.5 size-4 shrink-0 text-primary" /> {info.hours}
              </li>
            )}
          </ul>
          {social.length > 0 && (
            <ul className="mt-5 flex flex-wrap gap-2" data-footer-social>
              {social.map((s) => (
                <li key={s.key}>
                  <a href={s.href!} target="_blank" rel="noopener noreferrer" className="inline-flex h-8 items-center rounded-full border px-3 text-xs text-muted-foreground transition-colors hover:border-primary/40 hover:text-primary">
                    {s.label}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
        {COLUMNS.map((c) => (
          <nav key={c.title} aria-label={c.title}>
            <div className="text-xs font-semibold tracking-wider uppercase">{c.title}</div>
            <ul className="mt-4 grid gap-2.5">
              {c.links.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="text-sm text-muted-foreground transition-colors hover:text-primary">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="border-t">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-5 text-sm text-muted-foreground sm:px-6">
          <span data-footer-legal>
            © <CurrentYear /> {info.legalName || info.name}. All rights reserved.
            {info.gstin && <span className="ml-2">GSTIN {info.gstin}</span>}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="size-4 text-emerald-500" /> Every change is logged · Each business kept private
          </span>
        </div>
      </div>
    </footer>
  );
}
