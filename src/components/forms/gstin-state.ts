"use client";

import { useSyncExternalStore } from "react";

// The state code of the GSTIN picked in the open entry form, so live tax totals use the branch's state the same way
// the server does when saving. null: no GSTIN select on the form (the business's main GSTIN applies).
let current: string | null = null;
const listeners = new Set<() => void>();

export function setGstinState(state: string | null) {
  if (state === current) return;
  current = state;
  for (const l of listeners) l();
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useGstinState(): string | null {
  return useSyncExternalStore(subscribe, () => current, () => null);
}
