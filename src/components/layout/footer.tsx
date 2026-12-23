import Link from "next/link";
import { BriefcaseBusiness } from "lucide-react";
import { CurrentYear } from "@/components/layout/current-year";
import { getSiteInfo } from "@/lib/site-settings";
import { ShortcutsHelpButton } from "@/components/layout/shortcuts";

// Inside the app the menu already lists every page, so the footer stays to one quiet line.
const LINKS = [
  { href: "/account", label: "My account" },
  { href: "/help", label: "Help" },
  { href: "/support", label: "Support" },
  { href: "/privacy", label: "Privacy" },
];

export async function Footer() {
  const { name } = await getSiteInfo();
  return (
    <footer className="mt-auto border-t border-border/70 bg-card/60">
      <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-4 pr-20 text-sm text-muted-foreground sm:px-6 sm:pr-24 lg:px-8">
        <Link href="/" aria-label={`${name} home`} className="flex items-center gap-2 hover:text-foreground">
          <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-brand text-white">
            <BriefcaseBusiness className="size-4" />
          </span>
          <span>
            © <CurrentYear /> {name}
          </span>
        </Link>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-5 gap-y-1">
          <ShortcutsHelpButton className="hidden lg:inline-flex" />
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} className="hover:text-primary">
              {l.label}
            </Link>
          ))}
        </nav>
      </div>
    </footer>
  );
}
