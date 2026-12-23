import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import {
  AlertTriangle,
  ArrowUpFromLine,
  Banknote,
  Boxes,
  Hourglass,
  Receipt,
  ShoppingCart,
  ShoppingBag,
  TrendingUp,
  Users,
  Wallet,
  WalletMinimal,
  CircleDollarSign,
  PiggyBank,
} from "lucide-react";
import { requireOwner } from "@/lib/auth";
import { requestRange } from "@/lib/request";
import {
  getAttention,
  getExpenseByCategory,
  getMonthly,
  getPartyBalances,
  getStock,
  getSummary,
  getTodayStats,
} from "@/lib/queries";
import { pctChange, previousRange } from "@/lib/report-math";
import { rangeDays, toISODate } from "@/lib/dates";
import { money, qty } from "@/lib/money";
import { PageHeader, Panel, Kpi, Change, LinkChevronTile } from "@/components/layout/page";
import { SectionTabs } from "@/components/layout/section-tabs";
import { SetupChecklist } from "@/components/layout/setup-checklist";
import { DateRangeFilter } from "@/components/layout/date-range-filter";
import { Loading } from "@/components/layout/loading";
import { BarTrend, Donut, LineTrend } from "@/components/charts/charts";
import { BarList } from "@/components/charts/bar-list";
import { CRITICAL } from "@/lib/chart-colors";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Dashboard" };

export default function Page({ searchParams }: PageProps<"/dashboard">) {
  return (
    <Suspense fallback={<Loading />}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

const TILE = {
  sky: { box: "border-sky-500/20 bg-sky-500/8", chip: "bg-sky-500/15 text-sky-600 dark:text-sky-300" },
  violet: { box: "border-violet-500/20 bg-violet-500/8", chip: "bg-violet-500/15 text-violet-600 dark:text-violet-300" },
  emerald: { box: "border-emerald-500/20 bg-emerald-500/8", chip: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400" },
  indigo: { box: "border-indigo-500/20 bg-indigo-500/8", chip: "bg-indigo-500/15 text-indigo-600 dark:text-indigo-300" },
  amber: { box: "border-amber-500/20 bg-amber-500/8", chip: "bg-amber-500/15 text-amber-600 dark:text-amber-400" },
} as const;

function TodayTile({ tone, icon, label, value, wide }: { wide?: boolean; tone: keyof typeof TILE; icon: React.ReactNode; label: string; value: React.ReactNode }) {
  return (
    <div className={cn("flex items-center gap-3 rounded-xl border px-3 py-2.5", wide && "col-span-2 sm:col-span-1", TILE[tone].box)}>
      <span className={cn("grid size-9 shrink-0 place-items-center rounded-lg [&_svg]:size-4", TILE[tone].chip)}>{icon}</span>
      <div className="min-w-0">
        <div className="truncate text-xs text-muted-foreground">{label}</div>
        <div className="truncate text-base font-semibold tabular-nums">{value}</div>
      </div>
    </div>
  );
}

async function Content({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { range, today } = await requestRange(searchParams);
  const me = await requireOwner();
  const prev = previousRange(range);
  const days = rangeDays(range);
  const [stock, cur, before, monthly, slices, todayStats, attention, clients, suppliers] = await Promise.all([
    getStock(),
    getSummary(range),
    getSummary(prev),
    getMonthly(range),
    getExpenseByCategory(range, true),
    getTodayStats(today),
    getAttention(today),
    getPartyBalances("CLIENT"),
    getPartyBalances("SUPPLIER"),
  ]);
  const pending = clients.filter((c) => c.balance > 0.5);
  const pendingTotal = pending.reduce((s, c) => s + c.balance, 0);
  const payable = suppliers.filter((c) => c.balance > 0.5).reduce((s, c) => s + c.balance, 0);
  const stockValue = stock.reduce((s, r) => s + r.value, 0);
  const top = [...pending].sort((a, b) => b.balance - a.balance).slice(0, 7);
  const expTotal = cur.expenses + cur.staff;
  const prevExp = before.expenses + before.staff;
  const margin = cur.sales > 0 ? Math.round((cur.netProfit / cur.sales) * 100) : 0;
  const t = todayStats.summary;

  return (
    <>
      <SectionTabs section="dashboard" active="/dashboard" />
      <PageHeader title="Dashboard" description="How the business is doing - sales, costs, cash and what needs your attention.">
        <DateRangeFilter from={toISODate(range.from)} to={toISODate(range.to)} today={toISODate(today)} />
      </PageHeader>
      <SetupChecklist businessId={me.business.id} viewerId={me.id} />

      <section className="mb-5 rounded-2xl border bg-card p-3 shadow-sm shadow-primary/5">
        <h2 className="mb-2.5 flex items-center gap-2 px-1 text-sm font-semibold">
          <span className="relative flex size-2.5">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-75 motion-reduce:animate-none" />
            <span className="relative inline-flex size-2.5 rounded-full bg-emerald-500" />
          </span>
          Today
        </h2>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
          <TodayTile tone="sky" icon={<ArrowUpFromLine />} label="Sales today" value={money(t.sales)} />
          <TodayTile tone="violet" icon={<ShoppingBag />} label="Orders today" value={todayStats.deliveries} />
          <TodayTile tone="emerald" icon={<Wallet />} label="Cash in" value={money(t.cashIn)} />
          <TodayTile tone="indigo" icon={<WalletMinimal />} label="Paid to suppliers" value={money(t.cashOut - t.expenses - t.staff)} />
          <TodayTile wide tone="amber" icon={<Receipt />} label="Expenses" value={money(t.expenses)} />
        </div>
      </section>

      <section className="mb-5 grid gap-3 sm:grid-cols-3" aria-label="Needs attention">
        <LinkChevronTile
          href="/payments?cheque=PENDING"
          icon={<Banknote />}
          label="Cheques not cleared"
          value={attention.chequeCount ? `${attention.chequeCount} · ${money(attention.chequeAmount)}` : "None"}
          alert={attention.chequeCount > 0}
        />
        <LinkChevronTile
          href="/ageing"
          icon={<Hourglass />}
          label="Dues overdue 30+ days"
          value={
            attention.overdueClients
              ? `${money(attention.overdueAmount)} · ${attention.overdueClients} client${attention.overdueClients === 1 ? "" : "s"}`
              : "None"
          }
          alert={attention.overdueClients > 0}
        />
        <LinkChevronTile
          href="/stock"
          icon={<AlertTriangle />}
          label="Items low on stock"
          value={attention.lowItems.length || "None"}
          alert={attention.lowItems.length > 0}
        />
      </section>

      <div className="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Kpi label="Sales" value={money(cur.sales)} icon={<ShoppingCart />} accent="blue" change={<Change pct={pctChange(cur.sales, before.sales)} days={days} />} />
        <Kpi label="Purchases" value={money(cur.purchases)} icon={<Boxes />} accent="amber" change={<Change pct={pctChange(cur.purchases, before.purchases)} goodWhenUp={false} days={days} />} />
        <Kpi label="Expenses + Staff" value={money(expTotal)} sub={`Staff ${money(cur.staff)}`} icon={<Users />} accent="orange" change={<Change pct={pctChange(expTotal, prevExp)} goodWhenUp={false} days={days} />} />
        <Kpi
          label="Net profit"
          value={money(cur.netProfit)}
          sub={`${margin}% of sales`}
          icon={<TrendingUp />}
          accent={cur.netProfit >= 0 ? "green" : "red"}
          tone={cur.netProfit < 0 ? "bad" : undefined}
          change={<Change pct={pctChange(cur.netProfit, before.netProfit)} days={days} />}
        />
        <Kpi label="Cash received" value={money(cur.cashIn)} icon={<Wallet />} accent="sky" change={<Change pct={pctChange(cur.cashIn, before.cashIn)} days={days} />} />
        <Kpi label="Cash paid out" value={money(cur.cashOut)} sub="Suppliers + expenses + staff" icon={<WalletMinimal />} accent="indigo" change={<Change pct={pctChange(cur.cashOut, before.cashOut)} goodWhenUp={false} days={days} />} />
        <Kpi label="Pending from clients" value={money(pendingTotal)} sub="All-time outstanding (khata)" icon={<CircleDollarSign />} accent="amber" />
        <Kpi label="Stock value" value={money(stockValue)} sub={`Payable to suppliers ${money(payable)}`} icon={<PiggyBank />} accent="violet" />
      </div>

      <div className="mb-5 grid items-start gap-5 lg:grid-cols-3">
        <Panel title="Sales vs costs" description="Month by month" className="lg:col-span-2">
          <LineTrend
            data={monthly.map((m) => ({ month: m.month, Sales: m.sales, "Cost of goods sold": m.cogs, "Other costs": m.expenses }))}
            series={[{ key: "Sales" }, { key: "Cost of goods sold" }, { key: "Other costs" }]}
          />
        </Panel>
        <Panel title="Where the money goes" description="Expenses by category">
          <Donut data={slices} />
        </Panel>
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-3">
        <Panel title="Net profit by month" className="lg:col-span-2">
          <BarTrend
            data={monthly.map((m) => ({ month: m.month, Profit: Math.round(m.profit), color: m.profit < 0 ? CRITICAL : "var(--series-3)" }))}
            series={[{ key: "Profit", color: "var(--series-3)" }]}
            colorField="color"
            height={240}
          />
        </Panel>
        <div className="grid gap-5">
          <Panel
            title="Top pending payments"
            action={
              <Link href="/ledger" className="text-sm text-primary hover:underline">
                View ledger
              </Link>
            }
          >
            <BarList
              items={top.map((c) => ({ name: c.name, value: c.balance, href: `/ledger/${c.id}`, color: "var(--series-4)" }))}
              empty="No pending payments."
            />
          </Panel>
          {attention.lowItems.length > 0 && (
            <Panel title="Low stock">
              <ul className="grid gap-2">
                {attention.lowItems.map((s) => (
                  <li key={s.id} className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm">
                    <AlertTriangle className="size-4 shrink-0 text-amber-500" />
                    <span className="min-w-0 flex-1 truncate">{s.name}</span>
                    <span className="text-muted-foreground tabular-nums">
                      {qty(s.balance)} {s.unit} left
                    </span>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </div>
      </div>
    </>
  );
}
