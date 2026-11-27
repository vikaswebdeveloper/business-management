"use client";

import { useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

export type Tone = "blue" | "amber" | "sky" | "indigo" | "violet" | "orange" | "green" | "rose" | "slate";

const TONE: Record<Tone, string> = {
  blue: "bg-blue-500",
  amber: "bg-amber-500",
  sky: "bg-sky-500",
  indigo: "bg-indigo-500",
  violet: "bg-violet-500",
  orange: "bg-orange-500",
  green: "bg-emerald-500",
  rose: "bg-rose-500",
  slate: "bg-slate-400",
};

/**
 * One entry as a card. The top shows only what matters at a glance; a click on the card opens the rest.
 * The whole header is a button (cursor pointer, keyboard friendly, aria-expanded).
 */
export function RecordCard({
  title,
  subtitle,
  meta,
  amount,
  badges,
  tone = "slate",
  details,
  actions,
  muted,
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  /** a short extra line under the subtitle (truck, route ...) */
  meta?: React.ReactNode;
  amount?: React.ReactNode;
  badges?: React.ReactNode;
  tone?: Tone;
  /** label + value pairs shown when the card is open. Pass full = true for wide values (item lists, notes). */
  details?: { label: string; value: React.ReactNode; full?: boolean }[];
  actions?: React.ReactNode;
  muted?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const visible = (details ?? []).filter((d) => d.value !== null && d.value !== undefined && d.value !== "" && d.value !== false);

  return (
    <div
      data-record
      data-open={open}
      className={cn(
        "group/card relative overflow-hidden rounded-xl border bg-card shadow-xs transition-[box-shadow,border-color] duration-200 hover:border-primary/30 hover:shadow-md hover:shadow-primary/5 data-[open=true]:border-primary/30 data-[open=true]:shadow-md data-[open=true]:shadow-primary/5",
        muted && "opacity-70",
      )}
    >
      <span aria-hidden className={cn("absolute inset-y-0 left-0 w-1", TONE[tone])} />
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((o) => !o)}
        className="flex w-full cursor-pointer items-center gap-3 py-3 pr-3 pl-4 text-left outline-none transition-colors hover:bg-muted/40 focus-visible:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-inset sm:pr-4"
      >
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="truncate text-[15px] font-semibold">{title}</span>
            {badges}
          </span>
          {subtitle && <span className="mt-0.5 block truncate text-xs text-muted-foreground">{subtitle}</span>}
          {meta && <span className="mt-0.5 block text-xs text-muted-foreground">{meta}</span>}
        </span>
        {amount !== undefined && (
          <span className="shrink-0 text-right text-base font-semibold tracking-tight tabular-nums sm:text-lg">{amount}</span>
        )}
        <span
          aria-hidden
          className="grid size-7 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground transition-colors group-hover/card:bg-primary/10 group-hover/card:text-primary group-data-[open=true]/card:bg-primary/10 group-data-[open=true]/card:text-primary"
        >
          <ChevronDown className="size-4 transition-transform duration-300 group-data-[open=true]/card:rotate-180 motion-reduce:transition-none" />
        </span>
      </button>
      <div
        id={panelId}
        role="region"
        inert={!open}
        className={cn(
          "grid transition-[grid-template-rows] duration-300 ease-in-out motion-reduce:transition-none",
          open ? "grid-rows-[1fr]" : "invisible grid-rows-[0fr]",
        )}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="border-t border-dashed px-4 pt-3 pb-3 pl-5">
            {visible.length > 0 && (
              <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
                {visible.map((d) => (
                  <div key={d.label} className={cn("min-w-0", d.full && "sm:col-span-2 lg:col-span-3")}>
                    <dt className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">{d.label}</dt>
                    <dd className="mt-0.5 break-words">{d.value}</dd>
                  </div>
                ))}
              </dl>
            )}
            {actions && (
              <div className={cn("flex items-center justify-end gap-0.5", visible.length > 0 && "mt-3 border-t pt-2")}>{actions}</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function RecordList({ children, empty, count }: { children: React.ReactNode; empty: string; count: number }) {
  if (count === 0)
    return <div className="rounded-xl border border-dashed bg-card/60 py-10 text-center text-sm text-muted-foreground">{empty}</div>;
  return (
    <div className="grid gap-2.5">
      <p className="flex items-center gap-1.5 px-1 text-xs text-muted-foreground">
        <ChevronDown className="size-3.5" /> Click a card to see all its details
      </p>
      {children}
    </div>
  );
}
