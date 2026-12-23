import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { connection } from "next/server";
import { AuthShell } from "@/components/site/auth-shell";
import { Card, CardContent } from "@/components/ui/card";
import { ResetForm } from "./reset-form";
import { tokenIsLive } from "@/lib/tokens";

export const metadata: Metadata = { title: "Choose a new password", robots: { index: false } };

async function Content({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  const sp = await searchParams;
  const token = typeof sp.token === "string" ? sp.token : "";
  if (!(await tokenIsLive(token, "RESET"))) {
    return (
      <Card>
        <CardContent className="grid gap-3 text-center">
          <h2 className="text-lg font-semibold">This link is no longer valid</h2>
          <p className="text-sm text-muted-foreground">It may have expired or already been used.</p>
          <Link href="/forgot-password" className="text-sm font-medium text-primary hover:underline">Ask for a new link</Link>
        </CardContent>
      </Card>
    );
  }
  return <ResetForm token={token} />;
}

export default function ResetPasswordPage({ searchParams }: PageProps<"/reset-password">) {
  return (
    <AuthShell subtitle="Choose a new password">
      <Suspense fallback={<div className="h-56 animate-pulse rounded-xl bg-muted" />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </AuthShell>
  );
}
