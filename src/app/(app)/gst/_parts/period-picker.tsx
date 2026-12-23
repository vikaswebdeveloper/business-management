"use client";

import { useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { CalendarDays } from "lucide-react";
import { FancySelect } from "@/components/forms/fancy-select";

/** Financial year and month or quarter of a GST return. Keeps the other filters in the address. */
export function PeriodPicker({ fy, period, years, periods }: { fy: string; period: string; years: string[]; periods: { value: string; label: string }[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [, start] = useTransition();
  const go = (key: "fy" | "p", value: string) => {
    const p = new URLSearchParams(sp.toString());
    p.set("fy", key === "fy" ? value : fy);
    p.set("p", key === "p" ? value : period);
    start(() => router.replace(`${pathname}?${p.toString()}`, { scroll: false }));
  };
  return (
    <div className="flex w-full flex-wrap items-center gap-2 md:w-auto md:flex-nowrap" data-gst-period>
      <FancySelect
        ariaLabel="Financial year"
        className="w-full sm:w-36"
        icon={<CalendarDays className="size-4 shrink-0 text-primary" />}
        options={years.map((y) => ({ value: y, label: `FY ${y}` }))}
        value={fy}
        onValueChange={(v) => go("fy", v)}
      />
      <FancySelect ariaLabel="Return period" className="w-full sm:w-56" options={periods} value={period} onValueChange={(v) => go("p", v)} />
    </div>
  );
}
