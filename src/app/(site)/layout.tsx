import type { Metadata } from "next";
import { SiteHeader } from "@/components/site/site-header";
import { SiteFooter } from "@/components/site/site-footer";
import { Megaphone } from "lucide-react";
import { getSiteInfo } from "@/lib/site-settings";

// The public pages may be found by search engines. The app itself stays hidden (see robots.ts).
export async function generateMetadata(): Promise<Metadata> {
  const info = await getSiteInfo();
  return {
    robots: { index: true, follow: true },
    openGraph: { title: info.name, description: info.description, type: "website", siteName: info.name },
  };
}

/** The platform owner's notice, above the floating navbar (it is in the page flow, so the navbar sits below it). */
async function Announcement() {
  const { announcement } = await getSiteInfo();
  if (!announcement) return null;
  return (
    <div data-announcement role="note" className="relative z-50 bg-brand px-4 py-2 text-center text-sm text-white">
      <span className="inline-flex items-center gap-2">
        <Megaphone className="size-4 shrink-0" aria-hidden />
        {announcement}
      </span>
    </div>
  );
}

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-svh w-full min-w-0 flex-col">
      <a
        href="#content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:text-primary-foreground"
      >
        Skip to content
      </a>
      <div
        data-site-backdrop
        aria-hidden
        className="pointer-events-none fixed inset-0 -z-10 [background-image:radial-gradient(color-mix(in_oklch,var(--foreground)_9%,transparent)_1px,transparent_1px)] [background-size:26px_26px] [mask-image:linear-gradient(to_bottom,black,transparent_85%)]"
      />
      <Announcement />
      <SiteHeader />
      <main id="content" className="flex-1">
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}
