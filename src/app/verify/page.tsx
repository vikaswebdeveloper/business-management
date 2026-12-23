import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { connection } from "next/server";
import { AuthShell } from "@/components/site/auth-shell";
import { Card, CardContent } from "@/components/ui/card";
import { VerifyForm } from "./verify-form";
import { tokenIsLive } from "@/lib/tokens";

export const metadata: Metadata = { title: "Confirm your email", robots: { index: false } };

async function Content({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  const sp = await searchParams;
  const token = typeof sp.token === "string" ? sp.token : "";
  if (!(await tokenIsLive(token, "VERIFY"))) {
    return (
      <Card>
        <CardContent className="grid gap-3 text-center">
          <h2 className="text-lg font-semibold">This link is no longer valid</h2>
          <p className="text-sm text-muted-foreground">It may have expired or already been used. Log in and ask for a new confirmation email.</p>
          <Link href="/login" className="text-sm font-medium text-primary hover:underline">Go to log in</Link>
        </CardContent>
      </Card>
    );
  }
  return <VerifyForm token={token} />;
}

export default function VerifyPage({ searchParams }: PageProps<"/verify">) {
  return (
    <AuthShell subtitle="Confirm your email">
      <Suspense fallback={<div className="h-40 animate-pulse rounded-xl bg-muted" />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </AuthShell>
  );
}
