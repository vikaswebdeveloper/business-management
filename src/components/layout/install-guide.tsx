"use client";

import { Download, Monitor, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useInstallPrompt } from "@/components/layout/pwa";

/** How to install the app on each kind of device, with a one-tap button where the browser allows it. */
export function InstallGuide() {
  const { canPrompt, mode, install } = useInstallPrompt();
  if (mode === "standalone") {
    return <p className="text-sm text-emerald-700 dark:text-emerald-400">You are using the installed app on this device.</p>;
  }
  return (
    <div className="grid gap-4 text-sm" data-install-guide>
      {canPrompt && (
        <Button type="button" onClick={install} className="w-fit">
          <Download className="size-4" /> Install on this device
        </Button>
      )}
      <ul className="grid gap-3">
        <li className="flex gap-3">
          <Smartphone className="mt-0.5 size-4 shrink-0 text-primary" />
          <span>
            <strong>Android phone:</strong> open this website in Chrome, tap the menu (three dots), then <strong>Install app</strong> or{" "}
            <strong>Add to Home screen</strong>.
          </span>
        </li>
        <li className="flex gap-3">
          <Smartphone className="mt-0.5 size-4 shrink-0 text-primary" />
          <span>
            <strong>iPhone or iPad:</strong> open this website in Safari, tap <strong>Share</strong>, then <strong>Add to Home Screen</strong>.
          </span>
        </li>
        <li className="flex gap-3">
          <Monitor className="mt-0.5 size-4 shrink-0 text-primary" />
          <span>
            <strong>Computer:</strong> in Chrome or Edge, click the install icon at the right end of the address bar.
          </span>
        </li>
      </ul>
      <p className="text-xs text-muted-foreground">The app opens full screen with its own icon. Your data stays online, so it is the same on every device.</p>
    </div>
  );
}
