"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field } from "@/components/forms/fields";
import { Input } from "@/components/ui/input";
import { useFormAction } from "@/components/forms/use-form-action";
import { login } from "@/app/auth-actions";

export function LoginForm({ next }: { next: string }) {
  const { onSubmit, pending, error } = useFormAction(login);
  return (
    <Card>
      <CardContent>
        <form onSubmit={onSubmit} className="grid gap-4" noValidate>
          <input type="hidden" name="next" value={next} />
          <Field label="Username" htmlFor="username">
            <Input id="username" name="username" autoFocus autoCapitalize="none" autoComplete="username" spellCheck={false} />
          </Field>
          <Field label="Password" htmlFor="password">
            <Input id="password" name="password" type="password" autoComplete="current-password" />
          </Field>
          {error && (
            <p role="alert" className="text-sm text-red-600 dark:text-red-400">
              {error}
            </p>
          )}
          <Button type="submit" size="lg" className="w-full" disabled={pending}>
            {pending ? "Logging in…" : "Log in"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
