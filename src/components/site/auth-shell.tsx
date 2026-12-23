import Link from "next/link";
import { ArrowLeft, BriefcaseBusiness, Lock } from "lucide-react";
import { SiteHeader } from "@/components/site/site-header";
import { CurrentYear } from "@/components/layout/current-year";
import { BrandName } from "@/components/site/navbar";
import { getSiteInfo } from "@/lib/site-settings";
import { cn } from "@/lib/utils";

/** Page frame shared by login, sign-up, verify and password pages. */
export async function AuthShell({
  subtitle,
  note = "Private. Your data is only visible to the people you add.",
  wide,
  children,
}: {
  subtitle: string;
  note?: string;
  wide?: boolean;
  children: React.ReactNode;
}) {
  const { name } = await getSiteInfo();
  return (
    <div className="flex min-h-svh w-full min-w-0 flex-col">
      <SiteHeader />
      <main className="relative flex flex-1 items-center justify-center overflow-hidden px-4 pt-24 pb-10">
        <div className="pointer-events-none absolute -top-32 -left-32 size-[28rem] rounded-full bg-[radial-gradient(closest-side,color-mix(in_oklch,var(--primary)_25%,transparent),transparent)]" />
        <div className="pointer-events-none absolute -right-32 -bottom-32 size-[30rem] rounded-full bg-[radial-gradient(closest-side,color-mix(in_oklch,var(--brand-2)_25%,transparent),transparent)]" />
        <div className="pointer-events-none absolute top-1/3 -right-20 size-96 rounded-full bg-[radial-gradient(closest-side,oklch(0.75_0.12_230/0.15),transparent)]" />
        <div className={cn("relative w-full", wide ? "max-w-lg" : "max-w-sm")}>
          <div className="mb-6 flex flex-col items-center text-center">
            <Link href="/" aria-label={`${name} home`} className="flex flex-col items-center rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring/60">
              <span className="grid size-12 place-items-center rounded-2xl bg-brand text-white shadow-lg shadow-primary/30">
                <BriefcaseBusiness className="size-6" />
              </span>
              <span className="mt-3 text-xl font-semibold">
                <BrandName name={name} />
              </span>
            </Link>
            <h1 className="text-sm font-normal text-muted-foreground">{subtitle}</h1>
          </div>
          {children}
          <p className="mt-4 flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
            <Lock className="size-3.5" /> {note}
          </p>
          <Link href="/" className="mt-3 flex items-center justify-center gap-1.5 text-sm text-muted-foreground hover:text-primary">
            <ArrowLeft className="size-4" /> Back to home
          </Link>
        </div>
      </main>
      <footer className="border-t border-border/70 bg-card/70">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-xs text-muted-foreground sm:px-6">
          <span>
            © <CurrentYear /> {name}
          </span>
          <span className="flex gap-4">
            <Link href="/privacy" className="hover:text-primary">Privacy</Link>
            <Link href="/legal" className="hover:text-primary">Terms &amp; legal</Link>
            <Link href="/support" className="hover:text-primary">Support</Link>
          </span>
        </div>
      </footer>
    </div>
  );
}
