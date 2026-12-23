import { Suspense } from "react";
import type { Metadata } from "next";
import { CalendarClock, CreditCard, Layers } from "lucide-react";
import { rawDb } from "@/lib/db-raw";
import { requireAdmin } from "@/lib/auth";
import { fresh } from "@/lib/request";
import { fmtDate } from "@/lib/dates";
import { GRACE_DAYS, PLANS, daysLeft, graceEnds, mayBuy, planByCode, rupeesText, subscriptionState } from "@/lib/plans";
import { PageHeader, Kpi, KpiGrid, Panel } from "@/components/layout/page";
import { Loading } from "@/components/layout/loading";
import { PayButton } from "@/components/billing/pay-button";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Billing" };

export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <Content />
    </Suspense>
  );
}

const STATE_TEXT = {
  NONE: { label: "No plan", tone: "warn" as const, help: "Choose a plan below to start using your businesses." },
  ACTIVE: { label: "Active", tone: undefined, help: "" },
  GRACE: { label: "Ended", tone: "warn" as const, help: `Your plan has ended. Records can be viewed but not changed until you renew. Logins close after ${GRACE_DAYS} days.` },
  LOCKED: { label: "Locked", tone: "warn" as const, help: "Your plan ended and business logins are closed. Nothing is deleted: renew to open everything again." },
};

async function Content() {
  await fresh();
  const admin = await requireAdmin();
  const [org, orders, used] = await Promise.all([
    rawDb.organization.findUnique({ where: { id: admin.orgId } }),
    rawDb.planOrder.findMany({ where: { orgId: admin.orgId, status: "PAID" }, orderBy: { paidAt: "desc" }, take: 50 }),
    rawDb.business.count({ where: { orgId: admin.orgId } }),
  ]);
  const state = subscriptionState(org?.paidUntil);
  const limit = org?.businessLimit ?? 0;
  const paidUntil = org?.paidUntil ?? null;
  const current = planByCode(org?.planCode);
  const text = STATE_TEXT[state];
  const offered = PLANS.filter((p) => mayBuy(p, { planCode: org?.planCode }));
  const left = paidUntil ? daysLeft(paidUntil) : 0;

  return (
    <>
      <PageHeader title="Billing" description="Your plan, what it covers and your payments." />
      <KpiGrid>
        <Kpi label="Plan" value={current?.name ?? (state === "NONE" ? "None" : "Custom")} sub={text.label} icon={<CreditCard />} accent="violet" tone={text.tone} />
        <Kpi
          label={state === "ACTIVE" ? "Valid until" : "Ended on"}
          value={paidUntil ? fmtDate(paidUntil) : "-"}
          sub={state === "ACTIVE" ? `${left} ${left === 1 ? "day" : "days"} left` : state === "GRACE" && paidUntil ? `Logins close on ${fmtDate(graceEnds(paidUntil))}` : undefined}
          icon={<CalendarClock />}
          accent="blue"
          tone={state === "ACTIVE" && left <= 7 ? "warn" : undefined}
        />
        <Kpi label="Businesses" value={`${used} of ${limit}`} sub="used on this plan" icon={<Layers />} accent="green" />
      </KpiGrid>
      {text.help && <p className="mb-4 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm">{text.help}</p>}

      <Panel
        title={org?.planCode ? "Renew your plan" : "Choose a plan"}
        description={
          org?.planCode
            ? "Renew the pack you have, monthly or yearly. The time is added after your current plan ends, so you never lose days."
            : "Pick the pack that fits. Prices include everything; there are no extra fees."
        }
      >
        <div className={cn("grid gap-3 sm:grid-cols-2", offered.length > 2 && "xl:grid-cols-4")} data-plans>
          {offered.length === 0 && (
            <p className="text-sm text-muted-foreground sm:col-span-2">You are on a custom plan. Contact support to renew it.</p>
          )}
          {offered.map((p) => {
            return (
              <div key={p.code} data-plan={p.code} className="grid content-between gap-3 rounded-xl border bg-card p-4">
                <div>
                  <p className="text-sm font-medium">{p.name}</p>
                  <p className="mt-1 text-2xl font-semibold tracking-tight">{rupeesText(p.pricePaise)}</p>
                  <p className="text-xs text-muted-foreground">for {p.months === 1 ? "1 month" : "1 year"}, up to {p.businesses} {p.businesses === 1 ? "business" : "businesses"}</p>
                </div>
                <PayButton planCode={p.code} label={org?.planCode ? `Renew for ${rupeesText(p.pricePaise)}` : `Pay ${rupeesText(p.pricePaise)}`} variant={p.code === current?.code ? "default" : "outline"} />
              </div>
            );
          })}
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          {org?.planCode ? "Need a bigger or smaller pack, or more than 5 businesses?" : "Need more than 5 businesses, or a custom set-up?"}{" "}
          <Link className="text-primary hover:underline" href="/support#write">Write to us</Link> and we will change your pack.
        </p>
      </Panel>

      <Panel title="Payments" className="mt-4">
        {orders.length === 0 ? (
          <p className="text-sm text-muted-foreground">No payments yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm" data-payments>
              <thead>
                <tr className="text-left text-xs text-muted-foreground">
                  <th className="py-2 pr-4 font-medium">Receipt</th>
                  <th className="py-2 pr-4 font-medium">Date</th>
                  <th className="py-2 pr-4 font-medium">Plan</th>
                  <th className="py-2 pr-4 font-medium">Period</th>
                  <th className="py-2 text-right font-medium">Amount</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.id} className="border-t">
                    <td className="py-2 pr-4 tabular-nums">BM-{String(o.id).padStart(5, "0")}</td>
                    <td className="py-2 pr-4">{o.paidAt ? fmtDate(o.paidAt) : "-"}</td>
                    <td className="py-2 pr-4">{planByCode(o.planCode)?.name ?? o.planCode}</td>
                    <td className="py-2 pr-4">{o.periodStart && o.periodEnd ? `${fmtDate(o.periodStart)} to ${fmtDate(o.periodEnd)}` : "-"}</td>
                    <td className="py-2 text-right font-medium tabular-nums">{rupeesText(o.amountPaise)} <Badge variant="secondary" className="ml-1">Paid</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </>
  );
}
