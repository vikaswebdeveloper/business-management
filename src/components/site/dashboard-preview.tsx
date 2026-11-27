import { ChevronDown, TrendingUp, Truck } from "lucide-react";

const BARS = [46, 62, 54, 78, 66, 90];
const MONTHS = ["Jun", "Jul", "Aug", "Sep", "Oct", "Nov"];

/** A drawn sample of the dashboard for the home page. Not real data. */
export function DashboardPreview() {
  return (
    <div className="relative">
      <div className="absolute -inset-6 -z-10 rounded-[2rem] bg-[radial-gradient(closest-side,color-mix(in_oklch,var(--primary)_22%,transparent),transparent)] blur-0" />
      <div className="overflow-hidden rounded-2xl border bg-card shadow-2xl shadow-primary/15">
        <div className="flex items-center gap-1.5 border-b bg-muted/50 px-4 py-2.5">
          <span className="size-2.5 rounded-full bg-rose-400/80" />
          <span className="size-2.5 rounded-full bg-amber-400/80" />
          <span className="size-2.5 rounded-full bg-emerald-400/80" />
          <span className="ml-3 text-xs text-muted-foreground">Dashboard · sample data</span>
        </div>
        <div className="grid gap-3 p-4">
          <div className="grid grid-cols-3 gap-2.5">
            {[
              { k: "Sales", v: "₹14.2L", c: "var(--acc-blue)" },
              { k: "Purchases", v: "₹8.6L", c: "var(--acc-amber)" },
              { k: "Net profit", v: "₹3.9L", c: "var(--acc-green)" },
            ].map((x) => (
              <div key={x.k} className="relative overflow-hidden rounded-xl border bg-background/60 p-3">
                <div className="absolute inset-x-0 top-0 h-1" style={{ background: x.c }} />
                <div className="text-[11px] text-muted-foreground">{x.k}</div>
                <div className="mt-1 text-lg font-semibold tracking-tight tabular-nums">{x.v}</div>
              </div>
            ))}
          </div>
          <div className="rounded-xl border bg-background/60 p-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium">Sales by month</span>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-1.5 py-0.5 font-semibold text-emerald-700 dark:text-emerald-400">
                <TrendingUp className="size-3" /> 12.4%
              </span>
            </div>
            <div className="mt-3 flex h-28 items-end gap-2.5">
              {BARS.map((h, i) => (
                <div key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
                  <div className="w-full flex-none rounded-t-md bg-brand opacity-90" style={{ height: `calc(${h}% - 1.25rem)` }} />
                  <span className="text-[10px] text-muted-foreground">{MONTHS[i]}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="relative overflow-hidden rounded-xl border bg-background/60">
            <span className="absolute inset-y-0 left-0 w-1 bg-blue-500" />
            <div className="flex items-center gap-3 py-2.5 pr-3 pl-4">
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold">Patel Fashion House</div>
                <div className="mt-0.5 flex items-center gap-1 text-[11px] text-muted-foreground">
                  <Truck className="size-3" /> GJ-05-BX-4521 · Ramesh Yadav · Surat → Navsari
                </div>
              </div>
              <div className="text-sm font-semibold tabular-nums">₹49,215</div>
              <span className="grid size-6 place-items-center rounded-full bg-muted text-muted-foreground">
                <ChevronDown className="size-3.5" />
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
