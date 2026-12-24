"use client";

import { useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Input } from "@/components/ui/input";

/** "As at" date for the trial balance and the balance sheet */
export function AsOfFilter({ value, today }: { value: string; today: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [, start] = useTransition();
  return (
    <label className="flex items-center gap-2 text-sm text-muted-foreground">
      As at
      <Input
        type="date"
        aria-label="As at date"
        value={value}
        max={today}
        onChange={(e) => {
          if (!e.target.value) return;
          const p = new URLSearchParams(sp.toString());
          p.set("asOf", e.target.value);
          start(() => router.replace(`${pathname}?${p.toString()}`, { scroll: false }));
        }}
        className="bg-card shadow-xs md:w-38"
      />
    </label>
  );
}
