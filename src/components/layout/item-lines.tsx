import { money2, qty } from "@/lib/money";

type Line = { id: number; quantity: unknown; rate: unknown; amount?: unknown; item: { name: string; unit: string } };

/** Item list inside an opened card: name, quantity, fixed price, line amount */
export function ItemLines({ lines }: { lines: Line[] }) {
  return (
    <ul className="grid gap-1.5">
      {lines.map((l) => (
        <li key={l.id} className="flex flex-wrap items-baseline justify-between gap-x-3 rounded-lg bg-muted/50 px-2.5 py-1.5">
          <span className="font-medium">{l.item.name}</span>
          <span className="text-xs text-muted-foreground tabular-nums">
            {qty(l.quantity as number)} {l.item.unit} × {money2(l.rate as number)}
            {l.amount !== undefined && <b className="ml-2 font-semibold text-foreground">{money2(l.amount as number)}</b>}
          </span>
        </li>
      ))}
    </ul>
  );
}
