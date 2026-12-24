import { Suspense } from "react";
import type { Metadata } from "next";
import { Calculator, Receipt, ShoppingCart, TrendingUp, Wallet, WalletMinimal } from "lucide-react";
import { requireOwner } from "@/lib/auth";
import { fresh } from "@/lib/request";
import { getDefaultedReport } from "@/lib/summary";
import { toISODate } from "@/lib/dates";
import { money } from "@/lib/money";
import { PageHeader, Panel, Kpi, KpiGrid } from "@/components/layout/page";
import { SectionTabs } from "@/components/layout/section-tabs";
import { Loading } from "@/components/layout/loading";
import { PrintButton } from "@/components/layout/export-actions";
import { SummaryPicker } from "@/components/layout/summary-picker";
import { RecordCard, RecordList } from "@/components/layout/record-card";
import { ItemLines } from "@/components/layout/item-lines";
import { Badge } from "@/components/ui/badge";

export const metadata: Metadata = { title: "Daily & monthly summary" };

export default function Page({ searchParams }: PageProps<"/summary">) {
  return (
    <Suspense fallback={<Loading />}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

const shortDate = new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", timeZone: "UTC" });

async function Content({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await fresh();
  await requireOwner();
  const { p, report: r } = await getDefaultedReport(await searchParams);
  const s = r.summary;
  const date = toISODate(p.date);
  // everything after the cost of goods: freight, damaged or missing stock, expenses and staff, less round-off income
  const costs = s.freight + s.indirectCosts;

  return (
    <>
      <SectionTabs section="dashboard" active="/summary" />
      <PageHeader
        title="Daily & monthly summary"
        description={`${p.label} - everything that happened, calculated automatically. Print it or save it as PDF for the accountant.`}
      >
        <SummaryPicker mode={p.mode} date={date} prev={p.prev} next={p.next} />
        <PrintButton href={`/print/summary?mode=${p.mode}&date=${date}`} />
      </PageHeader>
      <KpiGrid className="xl:grid-cols-3">
        <Kpi label="Sales" value={money(s.sales)} sub={`${r.trips.filter((t) => t.kind === "OUT").length} sales`} icon={<ShoppingCart />} accent="blue" />
        <Kpi label="Purchases" value={money(s.purchases)} sub={`${r.trips.filter((t) => t.kind === "IN").length} purchase entries`} icon={<ShoppingCart />} accent="amber" />
        <Kpi label="Running costs" value={money(costs)} sub="Expenses, staff and freight" icon={<Receipt />} accent="orange" />
        <Kpi label="Net profit" value={money(s.netProfit)} sub={`Sales less goods cost ${money(s.cogs)} and running costs`} icon={<Calculator />} accent={s.netProfit >= 0 ? "green" : "red"} tone={s.netProfit < 0 ? "bad" : undefined} />
        <Kpi label="Cash received" value={money(r.payIn.total)} sub={`${r.payIn.count} payments`} icon={<Wallet />} accent="sky" />
        <Kpi label="Paid to suppliers" value={money(r.payOut.total)} sub={`${r.payOut.count} payments`} icon={<WalletMinimal />} accent="indigo" />
      </KpiGrid>
      <div className="grid items-start gap-5 lg:grid-cols-3">
        <div className="min-w-0 lg:col-span-2">
          <h2 className="mb-2.5 flex items-center gap-2 text-base font-medium">
            <TrendingUp className="size-4 text-primary" /> Trips
          </h2>
          <RecordList count={r.trips.length} empty="No purchases or sales in this period.">
            {r.trips.map((t) => (
              <RecordCard
                key={`${t.kind}${t.id}`}
                tone={t.kind === "OUT" ? "blue" : "amber"}
                title={t.party}
                subtitle={`${t.kind === "OUT" ? "Sale" : "Purchase"}${p.mode === "month" ? ` · ${shortDate.format(t.date)}` : ""}`}
                badges={<Badge variant="outline">{t.kind === "OUT" ? "Out" : "In"}</Badge>}
                meta={
                  [[t.truckNo, t.driverName].filter(Boolean).join(" · "), t.from || t.to ? `${t.from ?? "?"} → ${t.to ?? "?"}` : ""]
                    .filter(Boolean)
                    .join(" · ") || undefined
                }
                amount={money(t.amount)}
                details={[{ label: "Items", value: <ItemLines lines={t.lines} />, full: true }]}
              />
            ))}
          </RecordList>
        </div>
        <div className="grid gap-5">
          <Panel title="Expenses">
            <ul className="grid gap-2 text-sm">
              {r.expenses.map((e) => (
                <li key={e.name} className="flex items-center gap-2">
                  <span className="size-2.5 rounded-[3px]" style={{ background: e.color }} />
                  <span className="min-w-0 flex-1 truncate">{e.name}</span>
                  <span className="tabular-nums">{money(e.value)}</span>
                </li>
              ))}
              {r.staff.total > 0 && (
                <li className="flex items-center gap-2">
                  <span className="size-2.5 rounded-[3px] bg-slate-400" />
                  <span className="min-w-0 flex-1 truncate">Staff ({r.staff.count})</span>
                  <span className="tabular-nums">{money(r.staff.total)}</span>
                </li>
              )}
              {r.expenses.length === 0 && r.staff.total === 0 && <li className="text-muted-foreground">No expenses.</li>}
            </ul>
          </Panel>
          <Panel title="Payments">
            <dl className="grid gap-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Received from clients</dt>
                <dd className="font-medium tabular-nums">{money(r.payIn.total)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Paid to suppliers</dt>
                <dd className="font-medium tabular-nums">{money(r.payOut.total)}</dd>
              </div>
            </dl>
          </Panel>
        </div>
      </div>
    </>
  );
}
