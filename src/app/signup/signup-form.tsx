"use client";

import { useState } from "react";
import Link from "next/link";
import { MailCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field } from "@/components/forms/fields";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { useFormAction } from "@/components/forms/use-form-action";
import { signup } from "@/app/account-actions";

export function SignupForm() {
  const [email, setEmail] = useState<string | null>(null);
  const { onSubmit, pending, error } = useFormAction(signup, (form) => {
    setEmail(String(new FormData(form).get("email") ?? ""));
  });

  if (email) {
    return (
      <Card>
        <CardContent className="grid justify-items-center gap-3 py-4 text-center">
          <span className="grid size-12 place-items-center rounded-full bg-primary/10 text-primary">
            <MailCheck className="size-6" />
          </span>
          <h2 className="text-lg font-semibold">Check your email</h2>
          <p className="text-sm text-muted-foreground">
            We sent a confirmation link to <strong className="text-foreground">{email}</strong>. Open it to finish creating your account, then log in. The link works for 24 hours.
          </p>
          <p className="text-xs text-muted-foreground">Nothing there? Look in spam, or ask for a new link from the login page.</p>
          <Link href="/login" className="text-sm font-medium text-primary hover:underline">Go to log in</Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardContent>
        <form onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-2" noValidate>
          <Field label="Your full name" htmlFor="s-name" required>
            <Input id="s-name" name="name" autoComplete="name" autoFocus />
          </Field>
          <Field label="Company or business name" htmlFor="s-company" required>
            <Input id="s-company" name="company" autoComplete="organization" />
          </Field>
          <Field label="Email address" htmlFor="s-email" required hint="This is your login name">
            <Input id="s-email" name="email" type="email" inputMode="email" autoCapitalize="none" autoComplete="email" spellCheck={false} />
          </Field>
          <Field label="Mobile number" htmlFor="s-phone" hint="Optional">
            <Input id="s-phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" />
          </Field>
          <Field label="Password" htmlFor="s-password" required hint="At least 10 characters with letters and numbers">
            <PasswordInput id="s-password" name="password" autoComplete="new-password" />
          </Field>
          <Field label="Confirm password" htmlFor="s-confirm" required>
            <PasswordInput id="s-confirm" name="confirm" autoComplete="new-password" />
          </Field>
          <label className="flex items-start gap-2 text-sm sm:col-span-2">
            <input type="checkbox" name="agree" className="mt-1 size-4 accent-[var(--primary)]" />
            <span>
              I agree to the <Link href="/legal" className="text-primary hover:underline">terms</Link> and the{" "}
              <Link href="/privacy" className="text-primary hover:underline">privacy policy</Link>.
            </span>
          </label>
          {error && (
            <p role="alert" className="text-sm text-red-600 sm:col-span-2 dark:text-red-400">
              {error}
            </p>
          )}
          <Button type="submit" size="lg" className="w-full sm:col-span-2" disabled={pending}>
            {pending ? "Creating account…" : "Create account"}
          </Button>
          <p className="text-center text-sm text-muted-foreground sm:col-span-2">
            Already have an account? <Link href="/login" className="font-medium text-primary hover:underline">Log in</Link>
          </p>
        </form>
      </CardContent>
    </Card>
  );
}
