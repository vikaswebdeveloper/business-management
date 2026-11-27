import Link from "next/link";
import { cn } from "@/lib/utils";

export function Segmented({
  items,
  className,
}: {
  items: { href: string; label: string; active: boolean }[];
  className?: string;
}) {
  return (
    <div className={cn("inline-flex rounded-lg bg-muted p-0.5", className)}>
      {items.map((i) => (
        <Link
          key={i.label}
          href={i.href}
          scroll={false}
          className={cn(
            "rounded-md px-3 py-1.5 text-sm whitespace-nowrap text-muted-foreground transition-colors",
            i.active && "bg-background font-medium text-foreground shadow-sm",
          )}
        >
          {i.label}
        </Link>
      ))}
    </div>
  );
}

export function UnderlineTabs({
  items,
}: {
  items: { href: string; label: string; active: boolean }[];
}) {
  return (
    <div className="mb-5 flex flex-wrap gap-x-1 border-b">
      {items.map((i) => (
        <Link
          key={i.label}
          href={i.href}
          scroll={false}
          className={cn(
            "-mb-px border-b-2 border-transparent px-3 py-2 text-sm text-muted-foreground hover:text-foreground",
            i.active && "border-primary font-medium text-foreground",
          )}
        >
          {i.label}
        </Link>
      ))}
    </div>
  );
}
