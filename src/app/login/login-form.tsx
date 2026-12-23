"use client";

import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field } from "@/components/forms/fields";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { useFormAction } from "@/components/forms/use-form-action";
import { login } from "@/app/auth-actions";
import { resendVerification } from "@/app/account-actions";
import { DEMO_LOGIN } from "@/lib/demo";

export function LoginForm({
  next,
  notice,
  demo = true,
}: {
  next: string;
  notice: "" | "verified" | "reset";
  /** the platform owner can switch the public demo off */
  demo?: boolean;
}) {
  const [code, setCode] = useState<string | undefined>();
  const [sent, setSent] = useState(false);
  const [sending, startSend] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);

  function fillDemo() {
    const form = formRef.current;
    if (!form) return;
    (form.elements.namedItem("username") as HTMLInputElement).value =
      DEMO_LOGIN.email;
    (form.elements.namedItem("password") as HTMLInputElement).value =
      DEMO_LOGIN.password;
    form.requestSubmit();
  }
  const { onSubmit, pending, error } = useFormAction(async (fd) => {
    setSent(false);
    const res = await login(fd);
    setCode(res?.code);
    return res;
  });

  function resend(form: HTMLFormElement | null) {
    if (!form) return;
    const fd = new FormData();
    fd.set("email", String(new FormData(form).get("username") ?? ""));
    startSend(async () => {
      await resendVerification(fd);
      setSent(true);
    });
  }

  return (
    <div className="grid gap-4">
      <Card>
        <CardContent>
          <form
            ref={formRef}
            onSubmit={onSubmit}
            className="grid gap-4"
            noValidate
          >
            <input type="hidden" name="next" value={next} />
            {notice && (
              <p
                role="status"
                className="rounded-lg bg-emerald-500/10 px-3 py-2 text-sm text-emerald-700 dark:text-emerald-400"
              >
                {notice === "verified"
                  ? "Email confirmed. You can log in now."
                  : "Password changed. Log in with your new password."}
              </p>
            )}
            <Field label="Email" htmlFor="username">
              <Input
                id="username"
                name="username"
                type="email"
                inputMode="email"
                placeholder="you@gmail.com"
                autoFocus
                autoCapitalize="none"
                autoComplete="username"
                spellCheck={false}
              />
            </Field>
            <Field label="Password" htmlFor="password">
              <PasswordInput
                id="password"
                name="password"
                autoComplete="current-password"
              />
            </Field>
            {error && (
              <p
                role="alert"
                className="text-sm text-red-600 dark:text-red-400"
              >
                {error}
              </p>
            )}
            {code === "unverified" && (
              <div className="grid gap-2 text-sm">
                {sent ? (
                  <p
                    role="status"
                    className="text-emerald-700 dark:text-emerald-400"
                  >
                    If that address needs confirming, a new link is on its way.
                  </p>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={sending}
                    onClick={(e) => resend(e.currentTarget.form)}
                  >
                    {sending ? "Sending…" : "Send the confirmation email again"}
                  </Button>
                )}
              </div>
            )}
            <Button
              type="submit"
              size="lg"
              className="w-full"
              disabled={pending}
            >
              {pending ? "Logging in…" : "Log in"}
            </Button>
            <div className="flex flex-wrap justify-between gap-2 text-sm">
              <Link
                href="/forgot-password"
                className="text-muted-foreground hover:text-primary"
              >
                Forgot password?
              </Link>
              <Link
                href="/signup"
                className="font-medium text-primary hover:underline"
              >
                Create an account
              </Link>
            </div>
          </form>
        </CardContent>
      </Card>
      {demo && (
        <section
          data-demo-login
          aria-labelledby="demo-title"
          className="rounded-xl border border-dashed bg-card/60 p-4 text-sm"
        >
          <h2 id="demo-title" className="font-semibold">
            Just looking? Try the demo
          </h2>
          <p className="mt-1 text-muted-foreground">
            A shared account with sample data. Anyone can use it, so do not
            enter real information.
          </p>
          <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
            <dt className="text-muted-foreground">Email</dt>
            <dd className="font-medium break-all select-all">
              {DEMO_LOGIN.email}
            </dd>
            <dt className="text-muted-foreground">Password</dt>
            <dd className="font-medium tabular-nums select-all">
              {DEMO_LOGIN.password}
            </dd>
          </dl>
          <Button
            type="button"
            variant="outline"
            className="mt-3 w-full"
            disabled={pending}
            onClick={fillDemo}
          >
            Log in to the demo
          </Button>
        </section>
      )}
    </div>
  );
}
