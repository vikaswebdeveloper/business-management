"use client";

import { useEffect, useState } from "react";
import { Download, Share } from "lucide-react";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

/** registers the service worker (production only) */
export function RegisterSW() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {});
  }, []);
  return null;
}

/** "standalone" when already opened as an installed app, "ios" on iPhone / iPad Safari (no install prompt there), otherwise "web" */
export function installMode(): "standalone" | "ios" | "web" {
  if (typeof window === "undefined") return "web";
  const nav = navigator as Navigator & { standalone?: boolean };
  if (window.matchMedia("(display-mode: standalone)").matches || nav.standalone) return "standalone";
  const ua = navigator.userAgent;
  const ios = /iPad|iPhone|iPod/.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1);
  return ios ? "ios" : "web";
}

/** Listens for the browser's own install offer (Chrome, Edge, Samsung Internet, Android). */
export function useInstallPrompt() {
  const [evt, setEvt] = useState<InstallEvent | null>(null);
  const [mode, setMode] = useState<"standalone" | "ios" | "web">("web");
  useEffect(() => {
    // read once in the browser: the server cannot know the device
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMode(installMode());
    function onPrompt(e: Event) {
      e.preventDefault();
      setEvt(e as InstallEvent);
    }
    function onInstalled() {
      setEvt(null);
      setMode("standalone");
    }
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);
  async function install() {
    if (!evt) return;
    await evt.prompt();
    await evt.userChoice;
    setEvt(null);
  }
  return { canPrompt: !!evt, mode, install };
}

export function InstallButton() {
  const { canPrompt, mode, install } = useInstallPrompt();
  const [help, setHelp] = useState(false);
  // shown when the browser offers installing, and on iPhone / iPad where it is done from the Share menu
  if (mode === "standalone" || (!canPrompt && mode !== "ios")) return null;
  return (
    <div className="shrink-0 px-3 pb-2 transition-[opacity,padding] duration-300 ease-in-out motion-reduce:transition-none sb-collapsed:hidden">
      <button
        type="button"
        data-install-app
        aria-expanded={mode === "ios" ? help : undefined}
        onClick={() => (canPrompt ? install() : setHelp((h) => !h))}
        className="flex w-full cursor-pointer items-center gap-2 rounded-lg border border-dashed border-primary/40 bg-primary/5 px-3 py-2 text-left text-xs text-primary hover:bg-primary/10"
      >
        <Download className="size-3.5 shrink-0" />
        <span className="min-w-0 flex-1 font-medium">Install the app</span>
        <span className="shrink-0 text-muted-foreground">{mode === "ios" ? "iPhone" : "free"}</span>
      </button>
      {help && (
        <p role="status" className="mt-2 rounded-lg bg-muted px-3 py-2 text-xs leading-relaxed text-muted-foreground">
          In Safari, tap <Share className="inline size-3.5 align-text-bottom" /> <strong className="text-foreground">Share</strong>, then{" "}
          <strong className="text-foreground">Add to Home Screen</strong>. It then opens like an app, full screen.
        </p>
      )}
    </div>
  );
}
