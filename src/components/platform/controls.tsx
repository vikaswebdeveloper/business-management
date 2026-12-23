"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { useFormAction } from "@/components/forms/use-form-action";
import type { ActionState } from "@/lib/action-types";

/** A small form that runs one server action and shows the result under the button. */
export function ActionForm({
  action,
  submitLabel,
  children,
  className = "grid gap-3",
  variant = "default",
}: {
  action: (fd: FormData) => Promise<ActionState>;
  submitLabel: string;
  children: React.ReactNode;
  className?: string;
  variant?: "default" | "outline";
}) {
  const [saved, setSaved] = useState(false);
  const { onSubmit, pending, error } = useFormAction(action, () => setSaved(true));
  return (
    <form
      onSubmit={(e) => {
        setSaved(false);
        onSubmit(e);
      }}
      className={className}
      noValidate
    >
      {children}
      {error && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
      {saved && !error && !pending && (
        <p role="status" className="text-sm text-emerald-700 dark:text-emerald-400">
          Saved.
        </p>
      )}
      <Button type="submit" variant={variant} disabled={pending} className="justify-self-start">
        {pending ? "Saving…" : submitLabel}
      </Button>
    </form>
  );
}

/** One click that runs a server action, optionally after a "are you sure". */
export function ActionButton({
  action,
  args,
  label,
  confirm,
  variant = "outline",
  size = "sm",
}: {
  /** a server action; it and its arguments are sent from the server page, so they must be plain values */
  action: (...args: never[]) => Promise<ActionState>;
  args: unknown[];
  label: string;
  confirm?: string;
  variant?: "default" | "outline" | "secondary";
  size?: "sm" | "default";
}) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <span className="inline-grid gap-1">
      <Button
        type="button"
        variant={variant}
        size={size}
        disabled={pending}
        onClick={() => {
          if (confirm && !window.confirm(confirm)) return;
          setMsg(null);
          start(async () => {
            const res = await (action as (...a: unknown[]) => Promise<ActionState>)(...args);
            setMsg(res.ok ? { ok: true, text: "Done." } : { ok: false, text: res.error ?? "Could not do that" });
          });
        }}
      >
        {pending ? "Please wait…" : label}
      </Button>
      {msg && (
        <span role={msg.ok ? "status" : "alert"} className={msg.ok ? "text-xs text-emerald-700 dark:text-emerald-400" : "text-xs text-red-600 dark:text-red-400"}>
          {msg.text}
        </span>
      )}
    </span>
  );
}
