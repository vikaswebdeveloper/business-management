import { Suspense } from "react";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { AuthShell } from "@/components/site/auth-shell";
import { LoginForm } from "./login-form";
import { getCurrentUser, homeFor } from "@/lib/auth";
import { getSiteInfo } from "@/lib/site-settings";

export const metadata: Metadata = { title: "Log in" };

async function LoginContent({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await getCurrentUser();
  const sp = await searchParams;
  const next = typeof sp.next === "string" ? sp.next : "";
  if (user) redirect(homeFor(user));
  const { demoEnabled } = await getSiteInfo();
  return <LoginForm next={next} notice={sp.verified ? "verified" : sp.reset ? "reset" : ""} demo={demoEnabled} />;
}

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <AuthShell subtitle="Log in to continue">
      <Suspense fallback={<div className="h-64 animate-pulse rounded-xl bg-muted" />}>
        <LoginContent searchParams={searchParams} />
      </Suspense>
    </AuthShell>
  );
}
