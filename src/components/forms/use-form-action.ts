"use client";

import { useState, useTransition, type FormEvent } from "react";
import type { ActionState } from "@/lib/action-types";

/**
 * React 19 resets <form action> forms after every submit, even on errors. This hook submits through
 * onSubmit instead, keeps the fields on error, and only calls onSuccess (reset / close) on success.
 */
export function useFormAction(
  action: (fd: FormData) => Promise<ActionState>,
  onSuccess?: (form: HTMLFormElement) => void,
) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    setError(null);
    start(async () => {
      const res = await action(fd);
      if (res && res.ok) onSuccess?.(form);
      else if (res) setError(res.error ?? "Could not save. Please try again.");
    });
  }

  return { onSubmit, pending, error, setError };
}
