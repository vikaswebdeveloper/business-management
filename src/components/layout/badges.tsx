import { cn } from "@/lib/utils";

export function ChequeBadge({ status }: { status: string }) {
  if (!status) return null;
  const cls =
    status === "CLEARED"
      ? "border-emerald-500/25 bg-emerald-500/12 text-emerald-700 dark:text-emerald-400"
      : status === "BOUNCED"
        ? "border-rose-500/30 bg-rose-500/12 text-rose-700 dark:text-rose-400"
        : "border-amber-500/30 bg-amber-500/15 text-amber-700 dark:text-amber-400";
  const label = status === "CLEARED" ? "Cleared" : status === "BOUNCED" ? "Bounced" : "Not cleared";
  return <span className={cn("inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold", cls)}>{label}</span>;
}
