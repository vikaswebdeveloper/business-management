"use client";

import { useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { CalendarDays } from "lucide-react";
import { Input } from "@/components/ui/input";
import { FancySelect } from "@/components/forms/fancy-select";
import { PRESETS, matchPreset, parseISODate, presetRange, toISODate, type PresetKey } from "@/lib/dates";

export function DateRangeFilter({ from, to, today }: { from: string; to: string; today: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [, start] = useTransition();
  const todayD = parseISODate(today)!;
  const preset = matchPreset({ from: parseISODate(from)!, to: parseISODate(to)! }, todayD);

  function go(nextFrom: string, nextTo: string) {
    const p = new URLSearchParams(sp.toString());
    p.set("from", nextFrom);
    p.set("to", nextTo);
    p.delete("page");
    p.delete("edit");
    p.delete("editStaff");
    start(() => router.replace(`${pathname}?${p.toString()}`, { scroll: false }));
  }

  const options = [
    ...PRESETS.map((p) => ({ value: p.key, label: p.label })),
    { value: "custom", label: "Custom range", disabled: true },
  ];

  return (
    <>
      <FancySelect
        ariaLabel="Period"
        className="w-full md:w-40"
        icon={<CalendarDays className="size-4 shrink-0 text-primary" />}
        options={options}
        value={preset ?? "custom"}
        onValueChange={(v) => {
          if (v === "custom") return;
          const r = presetRange(v as PresetKey, todayD);
          go(toISODate(r.from), toISODate(r.to));
        }}
      />
      <div className="flex w-full items-center gap-2 md:w-auto">
        <Input
          type="date"
          aria-label="From date"
          value={from}
          max={to}
          onChange={(e) => e.target.value && go(e.target.value, to)}
          className="bg-card shadow-xs md:w-34"
        />
        <span className="text-sm text-muted-foreground">to</span>
        <Input
          type="date"
          aria-label="To date"
          value={to}
          min={from}
          onChange={(e) => e.target.value && go(from, e.target.value)}
          className="bg-card shadow-xs md:w-34"
        />
      </div>
    </>
  );
}
