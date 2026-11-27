import { Suspense } from "react";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { BriefcaseBusiness } from "lucide-react";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { CurrentYear } from "@/components/layout/current-year";
import { LoginForm } from "./login-form";
import { getCurrentUser, isOwner } from "@/lib/auth";
import { STAFF_HOME } from "@/lib/constants";

export const metadata: Metadata = { title: "Log in" };

async function LoginContent({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await getCurrentUser();
  const sp = await searchParams;
  const next = typeof sp.next === "string" ? sp.next : "";
  if (user) redirect(isOwner(user) ? "/" : STAFF_HOME);
  return <LoginForm next={next} />;
}

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <div className="relative grid min-h-svh w-full place-items-center overflow-hidden p-4">
      <div className="pointer-events-none absolute -top-32 -left-32 size-[28rem] rounded-full bg-[radial-gradient(closest-side,color-mix(in_oklch,var(--primary)_25%,transparent),transparent)]" />
      <div className="pointer-events-none absolute -right-32 -bottom-32 size-[30rem] rounded-full bg-[radial-gradient(closest-side,color-mix(in_oklch,var(--brand-2)_25%,transparent),transparent)]" />
      <div className="pointer-events-none absolute top-1/3 -right-20 size-96 rounded-full bg-[radial-gradient(closest-side,oklch(0.75_0.12_230/0.15),transparent)]" />
      <div className="absolute top-4 right-4">
        <ThemeToggle />
      </div>
      <div className="relative w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center text-center">
          <span className="grid size-12 place-items-center rounded-2xl bg-brand text-white shadow-lg shadow-primary/30">
            <BriefcaseBusiness className="size-6" />
          </span>
          <h1 className="mt-3 text-xl font-semibold">
            Business <span className="text-brand">Manager</span>
          </h1>
          <p className="text-sm text-muted-foreground">Log in to continue</p>
        </div>
        <Suspense fallback={<div className="h-64 animate-pulse rounded-xl bg-muted" />}>
          <LoginContent searchParams={searchParams} />
        </Suspense>
        <p className="mt-6 text-center text-xs text-muted-foreground">
          © <CurrentYear /> Business Manager · Inventory, payments &amp; accounts
        </p>
      </div>
    </div>
  );
}
