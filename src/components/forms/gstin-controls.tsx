"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FancySelect } from "@/components/forms/fancy-select";
import type { ActionState } from "@/lib/action-types";
import { cn } from "@/lib/utils";
import { setGstinState } from "@/components/forms/gstin-state";

/** A row button that runs a server action (bound to its record), after an optional confirmation. */
export function ActionButton({
  action,
  confirm,
  label,
  danger,
  children,
}: {
  action: () => Promise<ActionState>;
  confirm?: string;
  label: string;
  danger?: boolean;
  children?: React.ReactNode;
}) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={pending}
      onClick={() => {
        if (confirm && !window.confirm(confirm)) return;
        start(async () => {
          const res = await action();
          if (!res.ok) window.alert(res.error ?? "Could not save");
        });
      }}
      className={cn(
        "inline-flex h-7 cursor-pointer items-center gap-1 rounded-md px-2 text-xs text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 disabled:opacity-50 [&_svg]:size-3.5",
        danger && "hover:text-red-600",
      )}
    >
      {children ?? label}
    </button>
  );
}

/** Cookie the GST returns pages read to know which GSTIN to show (see src/lib/branches-server.ts). */
const COOKIE = "gst-gstin";

/**
 * Picks the GSTIN the GST returns are worked out for: the main one or a branch. Shown only when the business has more
 * than one GSTIN. The choice is remembered in a cookie, so every GST page and download uses it.
 */
export function GstinPicker({ options, value }: { options: { value: string; label: string }[]; value: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div data-gstin-picker className={cn("w-full sm:w-64", pending && "opacity-60")}>
      <FancySelect
        ariaLabel="GSTIN"
        options={options}
        defaultValue={value}
        onValueChange={(v) => {
          document.cookie = `${COOKIE}=${encodeURIComponent(v || "main")}; path=/; max-age=31536000; samesite=lax`;
          start(() => router.refresh());
        }}
      />
    </div>
  );
}

/** "GSTIN" select inside an entry form, shown only when the business has extra GSTINs. Posts branchId. */
/** states: the state code of each option (main = the business state), so the form's live totals follow the pick. */
export function GstinField({
  options,
  defaultValue = "main",
  states = {},
}: {
  options: { value: string; label: string }[];
  defaultValue?: string;
  states?: Record<string, string | null>;
}) {
  const [value, setValue] = useState(defaultValue);
  const state = states[value] ?? null;
  useEffect(() => {
    setGstinState(state);
    return () => setGstinState(null);
  }, [state]);
  if (options.length <= 1) return null;
  return (
    <div className="grid gap-1.5">
      <span className="text-sm font-medium" id="f-branchId-label">
        GSTIN
      </span>
      <FancySelect name="branchId" ariaLabel="GSTIN" options={options} value={value} onValueChange={(v) => setValue(v || "main")} />
    </div>
  );
}
