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
  const costs = s.freight + s.indirectCosts;
  const lossText = "text-red-600 dark:text-red-400";
  // a statement line: label, amount, and how it reads (detail lines are indented and muted)
  const line = (label: string, value: number, opts: { key?: string; strong?: boolean; detail?: boolean; band?: string; loss?: boolean } = {}) => (
    <TableRow key={opts.key ?? label} data-pl-row={opts.key} className={opts.band}>
      <TableCell className={cn(opts.detail && "pl-6 text-muted-foreground", opts.strong && "font-semibold")}>{label}</TableCell>
      <TableCell className={cn("text-right tabular-nums", opts.strong && "font-semibold", opts.loss && value < 0 && lossText)}>{money(value)}</TableCell>
    </TableRow>
  );
  const heading = (label: string) => (
    <TableRow key={label} className="hover:bg-transparent">
      <TableCell colSpan={2} className="pt-4 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
        {label}
      </TableCell>
    </TableRow>
  );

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
                {heading("Trading account")}
                {line("Sales", s.grossSales)}
                {s.salesReturns !== 0 && line("Less: returns from clients", s.salesReturns, { detail: true })}
                {line("Net sales", s.sales, { strong: true })}
                {line("Opening stock", s.openingStock, { detail: true, key: "opening-stock" })}
                {line("Add: purchases at cost, less returns to suppliers", s.purchaseCost, { detail: true, key: "purchase-cost" })}
                {line("Less: closing stock", s.closingStock, { detail: true, key: "closing-stock" })}
                {s.stockLoss !== 0 && line(s.stockLoss > 0 ? "Less: stock damaged or missing (shown below)" : "Add: extra stock found (shown below)", Math.abs(s.stockLoss), { detail: true })}
                {line("Cost of goods sold", s.cogs, { key: "cogs" })}
                {s.freight !== 0 && line("Freight on purchases", s.freight, { key: "freight" })}
                {s.books.directIncome !== 0 && line("Add: direct income (Books)", s.books.directIncome, { detail: true, key: "books-direct-income" })}
                {s.books.directExpense !== 0 && line("Less: direct expenses (Books)", s.books.directExpense, { detail: true, key: "books-direct-expense" })}
                {line("Gross profit", s.grossProfit, { strong: true, band: "bg-muted/40", loss: true })}
                {heading("Profit and loss account")}
                {s.stockLoss !== 0 && line(s.stockLoss > 0 ? "Less: damaged or missing stock" : "Add: extra stock found", Math.abs(s.stockLoss), { detail: true, key: "stock-loss" })}
                {cats.map((c) => line(`Less: ${c.name}`, c.value, { detail: true, key: `cat-${c.name}` }))}
                {line("Less: staff salaries, wages and bonus", s.staff, { detail: true, key: "staff" })}
                {s.roundOff !== 0 && line(s.roundOff > 0 ? "Add: round-off on bills" : "Less: round-off on bills", Math.abs(s.roundOff), { detail: true, key: "round-off" })}
                {s.books.indirectIncome !== 0 && line("Add: other income (Books)", s.books.indirectIncome, { detail: true, key: "books-other-income" })}
                {s.books.indirectExpense !== 0 && line("Less: other expenses (Books)", s.books.indirectExpense, { detail: true, key: "books-other-expense" })}
                {s.books.depreciation !== 0 && line("Less: depreciation on fixed assets", s.books.depreciation, { detail: true, key: "books-depreciation" })}
                {line("Net profit", s.netProfit, { strong: true, band: "bg-secondary/60", key: "net", loss: true })}
              </TableBody>
            </Table>
          </TableWrap>
          <p className="px-2 pt-3 text-xs leading-relaxed text-muted-foreground sm:px-0">
            Cost of goods sold is what the goods you sold cost to buy, at their moving average purchase cost, so a month already closed
            never changes. Goods bought but not sold yet are closing stock ({money(s.closingStock)}), not a cost. GST is left out: what you
            collect is owed to the government and what you can claim back is not a cost.
            {s.staffAdvances > 0 && ` Advances to staff this period (${money(s.staffAdvances)}) are money they owe back, so they are not an expense.`}{" "}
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
