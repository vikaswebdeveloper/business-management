import { Suspense } from "react";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { AuthShell } from "@/components/site/auth-shell";
import { SignupForm } from "./signup-form";
import Link from "next/link";
import { getCurrentUser, homeFor } from "@/lib/auth";
import { getSiteInfo } from "@/lib/site-settings";
import { Card, CardContent } from "@/components/ui/card";

export const metadata: Metadata = { title: "Create your account" };

async function Gate() {
  const user = await getCurrentUser();
  if (user) redirect(homeFor(user));
  const { signupsOpen } = await getSiteInfo();
  if (!signupsOpen) {
    return (
      <Card data-signups-closed>
        <CardContent className="grid gap-3 text-center text-sm">
          <p className="text-base font-semibold">Sign-ups are closed at the moment</p>
          <p className="text-muted-foreground">We are not taking new accounts right now. Write to us and we will let you know as soon as we are.</p>
          <Link href="/support#write" className="font-medium text-primary hover:underline">
            Contact us
          </Link>
          <p className="text-muted-foreground">
            Already have an account?{" "}
            <Link href="/login" className="font-medium text-primary hover:underline">
              Log in
            </Link>
          </p>
        </CardContent>
      </Card>
    );
  }
  return <SignupForm />;
}

export default function SignupPage() {
  return (
    <AuthShell subtitle="Create your account" wide note="We confirm your email before the account is used. Your details stay private.">
      <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-muted" />}>
        <Gate />
      </Suspense>
    </AuthShell>
  );
}
