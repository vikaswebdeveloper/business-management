"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field } from "@/components/forms/fields";
import { PasswordInput } from "@/components/ui/password-input";
import { useFormAction } from "@/components/forms/use-form-action";
import { resetPassword } from "@/app/account-actions";

export function ResetForm({ token }: { token: string }) {
  const router = useRouter();
  const { onSubmit, pending, error } = useFormAction(resetPassword, () => router.replace("/login?reset=1"));
  return (
    <Card>
      <CardContent>
        <form onSubmit={onSubmit} className="grid gap-4" noValidate>
          <input type="hidden" name="token" value={token} />
          <Field label="New password" htmlFor="rp-password" hint="At least 10 characters with letters and numbers">
            <PasswordInput id="rp-password" name="password" autoComplete="new-password" autoFocus />
          </Field>
          <Field label="Confirm new password" htmlFor="rp-confirm">
            <PasswordInput id="rp-confirm" name="confirm" autoComplete="new-password" />
          </Field>
          {error && (
            <p role="alert" className="text-sm text-red-600 dark:text-red-400">
              {error}
            </p>
          )}
          <Button type="submit" size="lg" disabled={pending}>
            {pending ? "Saving…" : "Change password"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
