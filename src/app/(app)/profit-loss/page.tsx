import { Suspense } from "react";
import type { Metadata } from "next";
import { Calculator, Receipt, ShoppingCart, TrendingUp } from "lucide-react";
import { requireOwner } from "@/lib/auth";
import { requestRange } from "@/lib/request";
import { getExpenseByCategory, getMonthly, getSummary } from "@/lib/queries";
import { toISODate } from "@/lib/dates";
import { money } from "@/lib/money";
import { PageHeader, Panel, Kpi, KpiGrid, TableWrap } from "@/components/layout/page";
import { DateRangeFilter } from "@/components/layout/date-range-filter";
import { ExcelLink } from "@/components/layout/export-actions";
import { Loading } from "@/components/layout/loading";
import { BarTrend, LineTrend } from "@/components/charts/charts";
import { CRITICAL } from "@/lib/chart-colors";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Profit & Loss" };

export default function Page({ searchParams }: PageProps<"/profit-loss">) {
  return (
    <Suspense fallback={<Loading />}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

async function Content({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { range, today } = await requestRange(searchParams);
  await requireOwner();
  const [s, monthly, cats] = await Promise.all([
    getSummary(range),
    getMonthly(range),
    getExpenseByCategory(range, false),
  ]);
  const pct = (n: number) => (s.sales > 0 ? `${((n / s.sales) * 100).toFixed(0)}% of sales` : undefined);
  const costs = s.freight + s.stockLoss + s.expenses + s.staff;
  const lossText = "text-red-600 dark:text-red-400";

  return (
    <>
      <PageHeader title="Profit & Loss" description="What you earned in the selected period: sales, less what the goods sold cost you, less every running cost.">
        <DateRangeFilter from={toISODate(range.from)} to={toISODate(range.to)} today={toISODate(today)} />
        <ExcelLink kind="profit-loss" />
      </PageHeader>
      <KpiGrid>
        <Kpi label="Sales" value={money(s.sales)} icon={<ShoppingCart />} accent="blue" />
        <Kpi label="Gross profit" value={money(s.grossProfit)} sub={pct(s.grossProfit)} icon={<TrendingUp />} accent={s.grossProfit >= 0 ? "green" : "red"} tone={s.grossProfit < 0 ? "bad" : undefined} />
        <Kpi label="Running costs" value={money(costs)} sub={pct(costs)} icon={<Receipt />} accent="orange" />
        <Kpi label="Net profit" value={money(s.netProfit)} sub={pct(s.netProfit)} icon={<Calculator />} accent={s.netProfit >= 0 ? "green" : "red"} tone={s.netProfit < 0 ? "bad" : undefined} />
      </KpiGrid>
      <Panel title="Sales, costs and profit" description="Month by month" className="mb-5">
        <LineTrend
          data={monthly.map((m) => ({ month: m.month, Sales: m.sales, "Total costs": m.cogs + m.expenses, "Net profit": m.profit }))}
          series={[{ key: "Sales" }, { key: "Total costs" }, { key: "Net profit", color: "var(--series-3)" }]}
        />
      </Panel>
      <div className="mb-5 grid items-start gap-5 xl:grid-cols-2">
        <Panel title="Profit & Loss statement" contentClassName="px-0 md:px-2 lg:px-4">
          <TableWrap>
            <Table>
              <TableBody>
                <TableRow>
                  <TableCell>Sales</TableCell>
                  <TableCell className="text-right tabular-nums">{money(s.grossSales)}</TableCell>
                </TableRow>
                {s.salesReturns !== 0 && (
                  <TableRow>
                    <TableCell className="text-muted-foreground">Less: returns from clients</TableCell>
                    <TableCell className="text-right tabular-nums">{money(s.salesReturns)}</TableCell>
                  </TableRow>
                )}
                <TableRow>
                  <TableCell className="font-medium">Net sales</TableCell>
                  <TableCell className="text-right font-medium tabular-nums">{money(s.sales)}</TableCell>
                </TableRow>
                <TableRow data-pl-row="cogs">
                  <TableCell className="text-muted-foreground">Less: cost of goods sold</TableCell>
                  <TableCell className="text-right tabular-nums">{money(s.cogs)}</TableCell>
                </TableRow>
                <TableRow className="bg-muted/40">
                  <TableCell className="font-semibold">Gross profit</TableCell>
                  <TableCell className={cn("text-right font-semibold tabular-nums", s.grossProfit < 0 && lossText)}>{money(s.grossProfit)}</TableCell>
                </TableRow>
                {s.freight !== 0 && (
                  <TableRow>
                    <TableCell className="text-muted-foreground">Less: freight on purchases</TableCell>
                    <TableCell className="text-right tabular-nums">{money(s.freight)}</TableCell>
                  </TableRow>
                )}
                {s.stockLoss !== 0 && (
                  <TableRow>
                    <TableCell className="text-muted-foreground">{s.stockLoss > 0 ? "Less: damaged or missing stock" : "Add: extra stock found"}</TableCell>
                    <TableCell className="text-right tabular-nums">{money(Math.abs(s.stockLoss))}</TableCell>
                  </TableRow>
                )}
                {cats.map((c) => (
                  <TableRow key={c.name}>
                    <TableCell className="text-muted-foreground">Less: {c.name}</TableCell>
                    <TableCell className="text-right tabular-nums">{money(c.value)}</TableCell>
                  </TableRow>
                ))}
                <TableRow>
                  <TableCell className="text-muted-foreground">Less: staff salaries / wages</TableCell>
                  <TableCell className="text-right tabular-nums">{money(s.staff)}</TableCell>
                </TableRow>
                <TableRow className="bg-secondary/60">
                  <TableCell className="font-semibold">Net profit</TableCell>
                  <TableCell className={cn("text-right font-semibold tabular-nums", s.netProfit < 0 && lossText)}>{money(s.netProfit)}</TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </TableWrap>
          <p className="px-2 pt-3 text-xs leading-relaxed text-muted-foreground sm:px-0">
            Cost of goods sold is what the goods you sold cost to buy, at their average purchase price. Goods you bought but have not sold
            yet are stock, not a cost: in this period you bought {money(s.purchases)} (after returns to suppliers, with freight).
            Payments received and made do not change profit; they change balances.
          </p>
        </Panel>
        <Panel title="Monthly breakdown" contentClassName="px-0 md:px-2 lg:px-4">
          <TableWrap>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Month</TableHead>
                  <TableHead className="text-right">Sales</TableHead>
                  <TableHead className="text-right">Cost of goods</TableHead>
                  <TableHead className="text-right">Other costs</TableHead>
                  <TableHead className="text-right">Profit</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {monthly.map((m) => (
                  <TableRow key={m.month}>
                    <TableCell>{m.month}</TableCell>
                    <TableCell className="text-right tabular-nums">{money(m.sales)}</TableCell>
                    <TableCell className="text-right tabular-nums">{money(m.cogs)}</TableCell>
                    <TableCell className="text-right tabular-nums">{money(m.expenses)}</TableCell>
                    <TableCell className={cn("text-right font-medium tabular-nums", m.profit < 0 && lossText)}>{money(m.profit)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableWrap>
        </Panel>
      </div>
      <Panel title="Profit by month">
        <BarTrend
          data={monthly.map((m) => ({ month: m.month, Profit: Math.round(m.profit), color: m.profit < 0 ? CRITICAL : "var(--series-3)" }))}
          series={[{ key: "Profit", color: "var(--series-3)" }]}
          colorField="color"
          height={240}
        />
      </Panel>
    </>
  );
}
