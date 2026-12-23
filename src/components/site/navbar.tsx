"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { BriefcaseBusiness, Menu } from "lucide-react";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { NAV_LINKS } from "@/lib/site";
import { cn } from "@/lib/utils";

/** The brand name with its last word in the brand colour, e.g. "Business <Manager>". */
export function BrandName({ name }: { name: string }) {
  const i = name.trim().lastIndexOf(" ");
  if (i < 0) return <span className="text-brand">{name}</span>;
  return (
    <>
      {name.slice(0, i)} <span className="text-brand">{name.slice(i + 1)}</span>
    </>
  );
}

export function Logo({ name, className }: { name: string; className?: string }) {
  return (
    <Link href="/" className={cn("group/logo flex items-center gap-2.5 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring/60", className)} aria-label={`${name} home`}>
      <span className="grid size-10 place-items-center rounded-xl bg-brand text-white shadow-md shadow-primary/30 transition-transform duration-300 group-hover/logo:-rotate-6 group-hover/logo:scale-105 motion-reduce:transition-none">
        <BriefcaseBusiness className="size-5" />
      </span>
      <span className="text-[17px] leading-tight font-semibold" data-brand>
        <BrandName name={name} />
      </span>
    </Link>
  );
}

/**
 * Floating top bar in three parts: logo on the left, the links in the middle, theme toggle and Log in / Dashboard on the right.
 * It slides in when the page opens and becomes a little smaller and firmer once you scroll.
 */
export function SiteNavbarView({ name, cta, mobileCta }: { name: string; cta: React.ReactNode; mobileCta: React.ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const active = (href: string) => (href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/"));

  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      setScrolled(window.scrollY > 12);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <header className="sticky top-0 z-40 h-0">
      <div className="absolute inset-x-0 top-3 px-3 sm:px-6">
        <div
          data-scrolled={scrolled}
          className={cn(
            "nav-enter mx-auto grid w-full grid-cols-2 items-center gap-4 rounded-2xl border bg-background/85 px-4 backdrop-blur-md transition-[max-width,height,box-shadow,background-color,border-color] duration-300 ease-out motion-reduce:transition-none sm:px-5 md:grid-cols-[1fr_auto_1fr]",
            scrolled
              ? "h-14 max-w-6xl border-border bg-background/95 shadow-lg shadow-primary/10"
              : "h-[4.5rem] max-w-7xl border-border/70 shadow-md shadow-primary/5",
          )}
        >
          <Logo name={name} className="justify-self-start" />
          <nav aria-label="Main" className="hidden items-center gap-2 md:flex">
            {NAV_LINKS.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                aria-current={active(l.href) ? "page" : undefined}
                className={cn(
                  "relative rounded-lg px-4 py-2 text-[15px] text-muted-foreground transition-colors duration-200 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60",
                  "after:absolute after:inset-x-4 after:-bottom-0.5 after:h-0.5 after:origin-center after:scale-x-0 after:rounded-full after:bg-primary after:transition-transform after:duration-200 hover:after:scale-x-100 motion-reduce:after:transition-none",
                  active(l.href) && "font-medium text-foreground after:scale-x-100",
                )}
              >
                {l.label}
              </Link>
            ))}
          </nav>
          <div className="flex items-center justify-end gap-2 justify-self-end">
            <ThemeToggle className="size-10" />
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
      </div>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="right" className="w-72 max-w-[85vw] gap-0 p-0">
          <SheetTitle className="sr-only">Menu</SheetTitle>
          <div className="flex h-16 items-center border-b px-4">
            <Logo name={name} />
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
