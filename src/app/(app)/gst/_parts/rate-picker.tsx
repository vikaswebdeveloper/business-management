"use client";

import { useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { FancySelect } from "@/components/forms/fancy-select";
import { COMPOSITION_RATES } from "@/lib/gst-math";

export function RatePicker({ rate }: { rate: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [, start] = useTransition();
  return (
    <FancySelect
      ariaLabel="Composition rate"
      className="w-full sm:w-72"
      options={COMPOSITION_RATES}
      value={rate}
      onValueChange={(v) => {
        const p = new URLSearchParams(sp.toString());
        p.set("rate", v);
        start(() => router.replace(`${pathname}?${p.toString()}`, { scroll: false }));
      }}
    />
  );
}
