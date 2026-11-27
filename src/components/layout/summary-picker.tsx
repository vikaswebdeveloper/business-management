"use client";

import { useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/** Day / month switch with previous and next buttons and a date picker */
export function SummaryPicker({ mode, date, prev, next }: { mode: "day" | "month"; date: string; prev: string; next: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const [, start] = useTransition();
  const go = (m: string, d: string) => start(() => router.replace(`${pathname}?mode=${m}&date=${d}`, { scroll: false }));
  const btn = "grid size-9 cursor-pointer place-items-center rounded-lg border bg-card shadow-xs outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/60";
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="inline-flex rounded-lg bg-muted p-0.5">
        {(["day", "month"] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => go(m, date)}
            aria-pressed={mode === m}
            className={cn(
              "cursor-pointer rounded-md px-3 py-1.5 text-sm text-muted-foreground transition-colors",
              mode === m && "bg-background font-medium text-foreground shadow-sm",
            )}
          >
            {m === "day" ? "Daily" : "Monthly"}
          </button>
        ))}
      </div>
      <button type="button" aria-label="Previous" className={btn} onClick={() => go(mode, prev)}>
        <ChevronLeft className="size-4" />
      </button>
      {mode === "day" ? (
        <Input type="date" aria-label="Date" value={date} onChange={(e) => e.target.value && go(mode, e.target.value)} className="w-40 bg-card shadow-xs" />
      ) : (
        <Input
          type="month"
          aria-label="Month"
          value={date.slice(0, 7)}
          onChange={(e) => e.target.value && go(mode, `${e.target.value}-01`)}
          className="w-40 bg-card shadow-xs"
        />
      )}
      <button type="button" aria-label="Next" className={btn} onClick={() => go(mode, next)}>
        <ChevronRight className="size-4" />
      </button>
    </div>
  );
}
