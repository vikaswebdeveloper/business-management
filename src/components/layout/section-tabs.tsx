import { Segmented } from "@/components/layout/segmented";

/** Pages that share one menu entry (for example Stock and Price list) are reached through these tabs. */
export const SECTIONS = {
  dashboard: [
    { href: "/dashboard", label: "Overview" },
    { href: "/summary", label: "Daily summary" },
  ],
  stock: [
    { href: "/stock", label: "Stock" },
    { href: "/prices", label: "Price list" },
  ],
  ledger: [
    { href: "/ledger", label: "Balances (khata)" },
    { href: "/ageing", label: "Dues ageing" },
  ],
  sales: [
    { href: "/outgoing", label: "All sales" },
    { href: "/outgoing?status=PENDING", label: "Pending orders" },
    { href: "/outgoing?cancelled=1", label: "Cancelled" },
    { href: "/quotations", label: "Quotations" },
  ],
  purchases: [
    { href: "/incoming", label: "All purchases" },
    { href: "/purchase-orders", label: "Purchase orders" },
  ],
  books: [
    { href: "/books", label: "Accounts" },
    { href: "/books/journal", label: "Journal vouchers" },
    { href: "/books/trial-balance", label: "Trial balance" },
    { href: "/books/balance-sheet", label: "Balance sheet" },
  ],
  settings: [
    { href: "/settings", label: "Settings" },
    { href: "/settings/branches", label: "GSTINs" },
    { href: "/settings/rates", label: "GST rate history" },
    { href: "/settings/printing", label: "Printing" },
    { href: "/settings/import", label: "Import and export" },
    { href: "/activity", label: "Activity log" },
  ],
} as const;

export function SectionTabs({ section, active }: { section: keyof typeof SECTIONS; active: string }) {
  return (
    <nav aria-label="Section" data-section-tabs className="mb-4">
      <Segmented items={SECTIONS[section].map((t) => ({ href: t.href, label: t.label, active: t.href === active }))} />
    </nav>
  );
}
