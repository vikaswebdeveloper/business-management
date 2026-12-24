import Link from "next/link";
import { CheckCircle2, Circle } from "lucide-react";
import { db } from "@/lib/db";
import { rawDb } from "@/lib/db-raw";
import { getBusiness } from "@/lib/queries";
import { SETUP_HIDDEN } from "@/lib/constants";
import { HideSetupButton } from "@/components/layout/hide-setup-button";

/** First steps for a new business. Shown on the dashboard until every step is done. */
export async function SetupChecklist({ businessId, viewerId }: { businessId: number; viewerId: number }) {
  const [business, items, clients, sales, logins, hidden] = await Promise.all([
    getBusiness(),
    db.item.count(),
    db.party.count({ where: { type: "CLIENT" } }),
    db.outgoing.count(),
    // logins other than the person looking (an administrator has no login inside the business, an owner does)
    rawDb.user.count({ where: { businessId, id: { not: viewerId } } }),
    db.setting.findFirst({ where: { key: SETUP_HIDDEN } }),
  ]);
  if (hidden) return null;
  const steps = [
    { done: !!(business.phone || business.address), label: "Add your business phone and address", hint: "They appear on invoices and statements.", href: "/settings" },
    { done: items > 0, label: "Add your products and their prices", hint: "Prices fill in by themselves on every sale and purchase.", href: "/settings?tab=items" },
    { done: clients > 0, label: "Add your first client", hint: "Anyone you sell to. Suppliers are added the same way.", href: "/ledger" },
    { done: sales > 0, label: "Record your first sale", hint: "Stock and the client's balance update automatically.", href: "/outgoing" },
    { done: logins > 0, label: "Give your staff their own login", hint: "Staff can add entries but cannot see reports or change settings.", href: "/settings?tab=users" },
  ];
  const left = steps.filter((s) => !s.done).length;
  if (left === 0) return null;
  return (
    <section data-setup-checklist className="mb-5 rounded-xl border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold">Get started</h2>
        <span className="flex items-center gap-3 text-sm text-muted-foreground">
          {steps.length - left} of {steps.length} done
          <HideSetupButton />
        </span>
      </div>
      <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
        <Link
          href="/setup"
          data-setup-wizard-link
          className="inline-flex h-8 items-center rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground hover:bg-primary/90"
        >
          Finish setting up
        </Link>
        <span className="text-xs text-muted-foreground">
          {business.gstin ? "Invoice series, bank details, items and parties, step by step." : "GSTIN, invoice series, bank details, items and parties, step by step. Items and parties can be imported from Excel."}
        </span>
      </p>
      <ol className="mt-3 grid gap-1">
        {steps.map((s) => (
          <li key={s.label}>
            <Link href={s.href} className="flex items-start gap-3 rounded-lg px-2 py-2 hover:bg-muted/60">
              {s.done ? <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-600" /> : <Circle className="mt-0.5 size-5 shrink-0 text-muted-foreground/60" />}
              <span>
                <span className={s.done ? "block text-sm text-muted-foreground line-through" : "block text-sm font-medium"}>{s.label}</span>
                {!s.done && <span className="block text-xs text-muted-foreground">{s.hint}</span>}
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
