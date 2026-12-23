"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

const EVERY_MS = 10_000;

/** True while someone is typing or has a dialog or menu open: refreshing then could get in their way. */
function busy(): boolean {
  if (document.querySelector('[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]')) return true;
  const el = document.activeElement as HTMLElement | null;
  if (!el) return false;
  return el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName);
}

/**
 * Keeps the open page up to date. Every few seconds (and as soon as the tab is shown again) it asks the server
 * whether anything changed; if so it reloads the page's data in place, without a full page load. A change that
 * arrives while you are typing waits until you leave the field.
 */
export function LiveRefresh({ initial = null }: { initial?: string | null }) {
  const router = useRouter();
  // the marker the page was rendered with, so a change made before the first check is not missed
  const last = useRef<string | null>(initial);
  const pending = useRef(false);

  useEffect(() => {
    if (initial) last.current = initial; // a fresh render brings the latest marker
  }, [initial]);

  useEffect(() => {
    let stopped = false;
    let inFlight = false;

    const apply = () => {
      if (!pending.current || busy() || document.hidden) return;
      pending.current = false;
      router.refresh();
    };

    const check = async () => {
      if (stopped || inFlight || document.hidden) return;
      inFlight = true;
      try {
        const res = await fetch("/api/live", { cache: "no-store" });
        if (!res.ok) return;
        const { stamp } = (await res.json()) as { stamp: string | null };
        if (stamp === null) return;
        if (last.current !== null && stamp !== last.current) pending.current = true;
        last.current = stamp;
      } catch {
        // offline or the server is restarting: try again on the next tick
      } finally {
        inFlight = false;
        apply();
      }
    };

    const onShow = () => {
      if (!document.hidden) void check();
    };
    void check();
    const timer = window.setInterval(check, EVERY_MS);
    document.addEventListener("visibilitychange", onShow);
    window.addEventListener("focus", onShow);
    document.addEventListener("focusout", apply);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onShow);
      window.removeEventListener("focus", onShow);
      document.removeEventListener("focusout", apply);
    };
  }, [router]);

  return null;
}
