"use client";

import { useState, useTransition } from "react";
import { setShareLinks } from "@/app/share-actions";

/** Settings switch for the public invoice links sent on WhatsApp. */
export function ShareLinksToggle({ on }: { on: boolean }) {
  const [checked, setChecked] = useState(on);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="grid gap-1.5" data-share-links>
      <label className="flex cursor-pointer items-start gap-3 text-sm">
        <input
          type="checkbox"
          className="mt-0.5 size-4 accent-emerald-600"
          checked={checked}
          disabled={pending}
          aria-describedby="share-links-hint"
          onChange={(e) => {
            const next = e.target.checked;
            setChecked(next);
            setError(null);
            start(async () => {
              const res = await setShareLinks(next);
              if (!res.ok) {
                setChecked(!next);
                setError(res.error ?? "Could not save");
              }
            });
          }}
        />
        <span className="font-medium">Add a link to the invoice when sharing on WhatsApp</span>
      </label>
      <p id="share-links-hint" className="pl-7 text-xs text-muted-foreground">
        Clients open a read-only copy of that one invoice, without logging in. Turning this off stops every link already sent.
      </p>
      {error && (
        <p role="alert" className="pl-7 text-xs text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
