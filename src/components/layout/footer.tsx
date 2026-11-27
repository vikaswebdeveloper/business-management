import Link from "next/link";
import { BriefcaseBusiness, Heart, MapPin, ShieldCheck } from "lucide-react";
import { CurrentYear } from "@/components/layout/current-year";

const DAILY = [
  { href: "/incoming", label: "Product Incoming" },
  { href: "/outgoing", label: "Product Outgoing" },
  { href: "/payments", label: "Payments" },
  { href: "/expenses", label: "Expenses" },
  { href: "/returns", label: "Returns & adjustments" },
];
const STOCK = [
  { href: "/stock", label: "Stock" },
  { href: "/account", label: "My account" },
];

export function Footer() {
  return (
    <footer className="mt-auto border-t border-border/70 bg-card">
      <div className="mx-auto grid w-full max-w-7xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)] lg:px-8">
        <div>
          <Link href="/" aria-label="Business Manager home" className="flex w-fit items-center gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand text-white">
              <BriefcaseBusiness className="size-5" />
            </span>
            <div>
              <div className="text-lg leading-tight font-semibold">
                Business <span className="text-brand">Manager</span>
              </div>
              <div className="text-sm text-muted-foreground">Inventory · Payments · Accounts</div>
            </div>
          </Link>
          <p className="mt-4 max-w-md text-[15px] leading-relaxed text-muted-foreground">
            Goods in from suppliers, deliveries to clients, payments, expenses and staff - every rupee tracked in one place.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border bg-background/60 px-3 py-1 text-sm">
              <MapPin className="size-3.5 text-primary" /> Surat, Gujarat
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border bg-background/60 px-3 py-1 text-sm">
              <ShieldCheck className="size-3.5 text-emerald-500" /> Every change is logged
            </span>
          </div>
        </div>
        <div>
          <div className="text-xs font-semibold tracking-wider uppercase">Daily work</div>
          <ul className="mt-3 grid gap-2.5">
            {DAILY.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="text-[15px] text-muted-foreground hover:text-primary">
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <div className="text-xs font-semibold tracking-wider uppercase">Stock &amp; account</div>
          <ul className="mt-3 grid gap-2.5">
            {STOCK.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="text-[15px] text-muted-foreground hover:text-primary">
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="border-t">
        <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-4 pr-20 text-sm text-muted-foreground sm:px-6 sm:pr-24 lg:px-8">
          <span>
            © <CurrentYear /> Business Manager. All rights reserved.
          </span>
          <span className="inline-flex items-center gap-1">
            v0.4 · Made with <Heart className="size-3.5 fill-primary text-primary" /> in India
          </span>
        </div>
      </div>
    </footer>
  );
}
