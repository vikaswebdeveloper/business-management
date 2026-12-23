"use client";

import { useTransition } from "react";
import { hideSetupChecklist } from "@/app/actions";

export function HideSetupButton() {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => start(async () => void (await hideSetupChecklist()))}
      className="cursor-pointer text-xs font-medium text-primary hover:underline disabled:opacity-50"
    >
      {pending ? "Hiding…" : "Hide"}
    </button>
  );
}
