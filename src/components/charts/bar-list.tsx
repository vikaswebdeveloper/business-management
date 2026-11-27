import Link from "next/link";
import { money, moneyCompact } from "@/lib/money";

export type BarItem = { name: string; value: number; href?: string; color?: string };

/** compact ranked list: rank, name, compact amount and a relative bar */
export function BarList({ items, empty = "Nothing to show." }: { items: BarItem[]; empty?: string }) {
  if (!items.length) return <p className="py-6 text-center text-sm text-muted-foreground">{empty}</p>;
  const max = Math.max(...items.map((i) => i.value), 1);
  return (
    <ol className="grid gap-3">
      {items.map((it, i) => {
        const pct = Math.max(3, (it.value / max) * 100);
        return (
          <li key={it.name + i} title={money(it.value)}>
            <div className="flex items-center gap-2 text-sm">
              <span className="w-4 text-xs text-muted-foreground tabular-nums">{i + 1}</span>
              {it.href ? (
                <Link href={it.href} className="min-w-0 flex-1 truncate hover:text-primary hover:underline">
                  {it.name}
                </Link>
              ) : (
                <span className="min-w-0 flex-1 truncate">{it.name}</span>
              )}
              <span className="font-medium tabular-nums">{moneyCompact(it.value)}</span>
            </div>
            <div className="mt-1 ml-6 h-1.5 rounded-full bg-muted">
              <div
                className="h-full rounded-full"
                style={{ width: `${pct}%`, background: it.color ?? "var(--series-1)" }}
              />
            </div>
          </li>
        );
      })}
    </ol>
  );
}
