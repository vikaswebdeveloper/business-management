"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/forms/fields";
import { useFormAction } from "@/components/forms/use-form-action";
import { changePassword } from "@/app/auth-actions";

export function ChangePasswordForm() {
  const [done, setDone] = useState(false);
  const { onSubmit, pending, error, setError } = useFormAction(changePassword, (form) => {
    form.reset();
    setDone(true);
  });
  return (
    <form
      onSubmit={(e) => {
        setDone(false);
        setError(null);
        onSubmit(e);
      }}
      className="grid max-w-sm gap-4"
      noValidate
    >
      <Field label="Current password" required htmlFor="cp-current">
        <Input id="cp-current" name="current" type="password" autoComplete="current-password" />
      </Field>
      <Field label="New password" required hint="At least 10 characters with letters and numbers" htmlFor="cp-next">
        <Input id="cp-next" name="next" type="password" autoComplete="new-password" />
      </Field>
      <Field label="Confirm new password" required htmlFor="cp-confirm">
        <Input id="cp-confirm" name="confirm" type="password" autoComplete="new-password" />
      </Field>
      {error && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
      {done && (
        <p role="status" className="text-sm text-emerald-600 dark:text-emerald-400">
          Password changed. Other devices have been logged out.
        </p>
      )}
      <Button type="submit" disabled={pending} className="w-fit">
        {pending ? "Saving…" : "Change password"}
      </Button>
    </form>
  );
}
