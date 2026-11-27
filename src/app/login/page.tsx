import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { ArrowLeft, BriefcaseBusiness, Lock } from "lucide-react";
import { SiteHeader } from "@/components/site/site-header";
import { CurrentYear } from "@/components/layout/current-year";
import { LoginForm } from "./login-form";
import { getCurrentUser, isOwner } from "@/lib/auth";
import { STAFF_HOME } from "@/lib/constants";
import { SITE } from "@/lib/site";

export const metadata: Metadata = { title: "Log in" };

async function LoginContent({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await getCurrentUser();
  const sp = await searchParams;
  const next = typeof sp.next === "string" ? sp.next : "";
  if (user) redirect(isOwner(user) ? "/dashboard" : STAFF_HOME);
  return <LoginForm next={next} />;
}

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <div className="flex min-h-svh w-full min-w-0 flex-col">
      <SiteHeader />
      <main className="relative flex flex-1 items-center justify-center overflow-hidden px-4 pt-24 pb-10">
        <div className="pointer-events-none absolute -top-32 -left-32 size-[28rem] rounded-full bg-[radial-gradient(closest-side,color-mix(in_oklch,var(--primary)_25%,transparent),transparent)]" />
        <div className="pointer-events-none absolute -right-32 -bottom-32 size-[30rem] rounded-full bg-[radial-gradient(closest-side,color-mix(in_oklch,var(--brand-2)_25%,transparent),transparent)]" />
        <div className="pointer-events-none absolute top-1/3 -right-20 size-96 rounded-full bg-[radial-gradient(closest-side,oklch(0.75_0.12_230/0.15),transparent)]" />
        <div className="relative w-full max-w-sm">
          <div className="mb-6 flex flex-col items-center text-center">
            <Link href="/" aria-label="Business Manager home" className="flex flex-col items-center rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring/60">
            <span className="grid size-12 place-items-center rounded-2xl bg-brand text-white shadow-lg shadow-primary/30">
              <BriefcaseBusiness className="size-6" />
            </span>
            <h1 className="mt-3 text-xl font-semibold">
              Business <span className="text-brand">Manager</span>
            </h1>
            </Link>
            <p className="text-sm text-muted-foreground">Log in to continue</p>
          </div>
          <Suspense fallback={<div className="h-64 animate-pulse rounded-xl bg-muted" />}>
            <LoginContent searchParams={searchParams} />
          </Suspense>
          <p className="mt-4 flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
            <Lock className="size-3.5" /> Private. Only people added by the owner can log in.
          </p>
          <Link href="/" className="mt-3 flex items-center justify-center gap-1.5 text-sm text-muted-foreground hover:text-primary">
            <ArrowLeft className="size-4" /> Back to home
          </Link>
        </div>
      </main>
      <footer className="border-t border-border/70 bg-card/70">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-xs text-muted-foreground sm:px-6">
          <span>
            © <CurrentYear /> {SITE.name}
          </span>
          <span className="flex gap-4">
            <Link href="/privacy" className="hover:text-primary">
              Privacy
            </Link>
            <Link href="/legal" className="hover:text-primary">
              Terms &amp; legal
            </Link>
            <Link href="/support" className="hover:text-primary">
              Support
            </Link>
          </span>
        </div>
      </footer>
    </div>
  );
}
