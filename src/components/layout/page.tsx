import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { pctText } from "@/lib/format";

export function PageHeader({
  title,
  description,
  children,
}: {
  title: string;
  description?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
      <div className="min-w-0">
        <h1 className="text-[1.375rem] leading-tight font-semibold tracking-tight sm:text-2xl">{title}</h1>
        <div className="mt-1.5 h-1 w-10 rounded-full bg-brand" />
        {description && <p className="mt-2 max-w-3xl text-sm text-muted-foreground">{description}</p>}
      </div>
      {children && (
        <div className="flex flex-wrap items-center gap-2 md:flex-nowrap xl:shrink-0">{children}</div>
      )}
    </div>
  );
}

export function Panel({
  title,
  description,
  action,
  children,
  className,
  contentClassName,
}: {
  title?: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  contentClassName?: string;
}) {
  return (
    <Card className={className}>
      {(title || action) && (
        <CardHeader>
          {title && <CardTitle>{title}</CardTitle>}
          {description && <CardDescription>{description}</CardDescription>}
          {action && <CardAction>{action}</CardAction>}
        </CardHeader>
      )}
      <CardContent className={contentClassName}>{children}</CardContent>
    </Card>
  );
}

export type Accent = "blue" | "sky" | "green" | "amber" | "orange" | "violet" | "indigo" | "red";

export function Change({ pct, goodWhenUp = true, days }: { pct: number | null | undefined; goodWhenUp?: boolean; days: number }) {
  if (pct === undefined) return null;
  if (pct === null) return <span className="text-xs text-muted-foreground">No data for previous period</span>;
  if (Math.abs(pct) < 0.05)
    return (
      <span className="text-xs text-muted-foreground">
        <span aria-hidden>•</span>
        <span className="sr-only">No change</span> vs previous {days} days
      </span>
    );
  const up = pct > 0;
  const favorable = up === goodWhenUp;
  return (
    <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
      <span
        className={cn(
          "inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-semibold tabular-nums",
          favorable
            ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400"
            : "bg-amber-500/15 text-amber-700 dark:text-amber-400",
        )}
      >
        <span aria-hidden>{up ? "▲" : "▼"}</span>
        <span className="sr-only">{up ? "Up" : "Down"}</span>
        {pctText(pct)}
      </span>
      vs previous {days} days
    </span>
  );
}

export function Kpi({
  label,
  value,
  sub,
  icon,
  accent,
  index = 0,
  tone,
  change,
}: {
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  icon?: React.ReactNode;
  accent?: Accent;
  index?: number;
  tone?: "bad" | "warn";
  change?: React.ReactNode;
}) {
  const color = accent ? `var(--acc-${accent})` : `var(--kpi-${(index % 4) + 1})`;
  return (
    <Card
      size="sm"
      data-kpi={label}
      className="relative overflow-hidden transition-shadow hover:shadow-md"
      style={{ "--kpi-c": color } as React.CSSProperties}
    >
      <div className="absolute inset-x-0 top-0 h-1 bg-(--kpi-c)" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(9rem_6rem_at_100%_0%,color-mix(in_oklch,var(--kpi-c)_13%,transparent),transparent_70%)]" />
      <CardContent className="relative grid gap-1">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          {icon && (
            <span className="grid size-6 shrink-0 place-items-center rounded-md bg-(--kpi-c)/15 text-(--kpi-c) [&_svg]:size-3.5">
              {icon}
            </span>
          )}
          <span className="truncate">{label}</span>
        </div>
        <div
          data-kpi-value
          className={cn(
            "text-lg font-semibold tracking-tight tabular-nums sm:text-xl",
            tone === "bad" && "text-red-600 dark:text-red-400",
            tone === "warn" && "text-amber-600 dark:text-amber-400",
          )}
        >
          {value}
        </div>
        {sub && <div className="text-xs text-muted-foreground">{sub}</div>}
        {change}
      </CardContent>
    </Card>
  );
}

export function KpiGrid({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("mb-5 grid grid-cols-2 gap-3 xl:grid-cols-4", className)}>{children}</div>;
}

export function EmptyRow({ cols, text }: { cols: number; text: string }) {
  return (
    <tr>
      <td colSpan={cols} className="py-10 text-center text-sm text-muted-foreground">
        {text}
      </td>
    </tr>
  );
}

export function TableWrap({ children }: { children: React.ReactNode }) {
  return <div className="relative w-full overflow-x-auto">{children}</div>;
}

export function LinkChevronTile({
  href,
  icon,
  label,
  value,
  alert,
}: {
  href: string;
  icon: React.ReactNode;
  label: string;
  value: React.ReactNode;
  alert: boolean;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "group flex items-center gap-3 rounded-xl border px-3 py-2.5 transition-colors",
        alert
          ? "border-amber-500/30 bg-amber-500/8 hover:bg-amber-500/12"
          : "border-emerald-500/25 bg-emerald-500/8 hover:bg-emerald-500/12",
      )}
    >
      <span
        className={cn(
          "grid size-9 shrink-0 place-items-center rounded-lg [&_svg]:size-4",
          alert ? "bg-amber-500/15 text-amber-600 dark:text-amber-400" : "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
        )}
      >
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-xs text-muted-foreground">{label}</span>
        <span className="block truncate text-sm font-semibold tabular-nums">{value}</span>
      </span>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
    </Link>
  );
}
