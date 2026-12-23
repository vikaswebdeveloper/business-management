"use client";

import { useTransition } from "react";
import { ArrowRight, Building2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FancySelect } from "@/components/forms/fancy-select";
import { setBusinessActive, switchBusiness } from "@/app/admin-actions";

/** Sidebar dropdown for an admin: choose which of your businesses you are working in. */
export function BusinessSwitcher({
  businesses,
  currentId,
}: {
  businesses: { id: number; name: string }[];
  currentId: number | null;
}) {
  const [pending, start] = useTransition();
  return (
    <div className="grid gap-1 sb-collapsed:hidden" data-business-switcher>
      <span className="px-0.5 text-[10px] font-semibold tracking-wider text-muted-foreground/80 uppercase">Working in</span>
      <FancySelect
        ariaLabel="Switch business"
        icon={<Building2 className="size-4 shrink-0 text-primary" />}
        options={businesses.map((b) => ({ value: String(b.id), label: b.name }))}
        value={currentId ? String(currentId) : ""}
        placeholder="Choose a business…"
        disabled={pending}
        onValueChange={(v) => {
          if (v && Number(v) !== currentId) start(() => switchBusiness(Number(v)));
        }}
      />
    </div>
  );
}

export function OpenBusinessButton({ id, label = "Open" }: { id: number; label?: string }) {
  const [pending, start] = useTransition();
  return (
    <Button type="button" size="sm" disabled={pending} onClick={() => start(() => switchBusiness(id))}>
      {pending ? "Opening…" : label}
      <ArrowRight className="size-3.5" />
    </Button>
  );
}

/** Opens the business at its list of logins, where the admin gives people access to it. */
export function ManageLoginsButton({ id }: { id: number }) {
  const [pending, start] = useTransition();
  return (
    <Button type="button" variant="outline" size="sm" disabled={pending} onClick={() => start(() => switchBusiness(id, "logins"))}>
      {pending ? "Opening…" : "Manage logins"}
    </Button>
  );
}

export function ToggleBusinessButton({ id, active }: { id: number; active: boolean }) {
  const [pending, start] = useTransition();
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={pending}
      onClick={() => {
        if (active && !window.confirm("Switch this business off? Its logins stop working until you switch it on again. No data is deleted.")) return;
        start(async () => {
          const res = await setBusinessActive(id, !active);
          if (!res.ok) window.alert(res.error ?? "Could not change");
        });
      }}
    >
      {active ? "Switch off" : "Switch on"}
    </Button>
  );
}
