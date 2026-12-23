"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field } from "@/components/forms/fields";
import { Input } from "@/components/ui/input";
import { useFormAction } from "@/components/forms/use-form-action";
import { forgotPassword } from "@/app/account-actions";

export function ForgotForm() {
  const [done, setDone] = useState(false);
  const { onSubmit, pending, error } = useFormAction(forgotPassword, () => setDone(true));
  return (
    <Card>
      <CardContent>
        {done ? (
          <div className="grid gap-3 text-center">
            <h2 className="text-lg font-semibold">Check your email</h2>
            <p className="text-sm text-muted-foreground">If an account exists for that address, we sent a link to choose a new password. It works for 1 hour.</p>
            <Link href="/login" className="text-sm font-medium text-primary hover:underline">Back to log in</Link>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="grid gap-4" noValidate>
            <p className="text-sm text-muted-foreground">Enter the email address you signed up with. Business logins created by an administrator have no email: ask your administrator to set a new password.</p>
            <Field label="Email address" htmlFor="fp-email">
              <Input id="fp-email" name="email" type="email" inputMode="email" autoCapitalize="none" autoComplete="email" autoFocus />
            </Field>
            {error && (
              <p role="alert" className="text-sm text-red-600 dark:text-red-400">
                {error}
              </p>
            )}
            <Button type="submit" size="lg" disabled={pending}>
              {pending ? "Sending…" : "Send reset link"}
            </Button>
            <Link href="/login" className="text-center text-sm text-muted-foreground hover:text-primary">Back to log in</Link>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
