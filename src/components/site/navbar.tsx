"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { BriefcaseBusiness, Menu } from "lucide-react";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { NAV_LINKS, SITE } from "@/lib/site";
import { cn } from "@/lib/utils";

export function Logo({ className }: { className?: string }) {
  return (
    <Link href="/" className={cn("flex items-center gap-2.5 outline-none focus-visible:ring-2 focus-visible:ring-ring/60 rounded-lg", className)} aria-label={`${SITE.name} home`}>
      <span className="grid size-9 place-items-center rounded-xl bg-brand text-white shadow-md shadow-primary/30">
        <BriefcaseBusiness className="size-[18px]" />
      </span>
      <span className="text-[15px] leading-tight font-semibold">
        Business <span className="text-brand">Manager</span>
      </span>
    </Link>
  );
}

/** Top bar of the public website. `cta` is the Log in / Open app button (it knows whether you are signed in). */
export function SiteNavbarView({ cta, mobileCta }: { cta: React.ReactNode; mobileCta: React.ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const active = (href: string) => (href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/"));
  return (
    <header className="sticky top-0 z-40 border-b border-border/70 bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-4 px-4 sm:px-6">
        <Logo />
        <nav aria-label="Main" className="ml-6 hidden items-center gap-1 md:flex">
          {NAV_LINKS.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              aria-current={active(l.href) ? "page" : undefined}
              className={cn(
                "rounded-lg px-3 py-1.5 text-sm text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60",
                active(l.href) && "bg-primary/10 font-medium text-primary hover:bg-primary/10 hover:text-primary",
              )}
            >
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <ThemeToggle />
          <div className="hidden md:block">{cta}</div>
          <button
            type="button"
            aria-label="Open menu"
            onClick={() => setOpen(true)}
            className="grid size-10 cursor-pointer place-items-center rounded-xl outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/60 md:hidden"
          >
            <Menu className="size-6" />
          </button>
        </div>
      </div>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="right" className="w-72 max-w-[85vw] gap-0 p-0">
          <SheetTitle className="sr-only">Menu</SheetTitle>
          <div className="flex h-16 items-center border-b px-4">
            <Logo />
          </div>
          <nav className="grid gap-1 p-3" aria-label="Mobile">
            {NAV_LINKS.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                onClick={() => setOpen(false)}
                className={cn(
                  "rounded-lg px-3 py-2.5 text-[15px] text-foreground/80 hover:bg-muted",
                  active(l.href) && "bg-primary/10 font-medium text-primary",
                )}
              >
                {l.label}
              </Link>
            ))}
          </nav>
          <div className="mt-auto border-t p-4">{mobileCta}</div>
        </SheetContent>
      </Sheet>
    </header>
  );
}
