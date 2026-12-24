import { Suspense } from "react";
import type { Metadata } from "next";
import { Landmark, Scale, TrendingUp, Wallet } from "lucide-react";
import { requireOwner } from "@/lib/auth";
import { fresh, one } from "@/lib/request";
import { fmtDate, parseISODate, todayDate, toISODate } from "@/lib/dates";
import { money } from "@/lib/money";
import { fyLabel } from "@/lib/books-math";
import { booksReport } from "@/lib/books-report";
import { PageHeader, Panel, Kpi, KpiGrid } from "@/components/layout/page";
import { SectionTabs } from "@/components/layout/section-tabs";
import { ExcelLink } from "@/components/layout/export-actions";
import { Loading } from "@/components/layout/loading";
import { AsOfFilter } from "@/components/books/as-of-filter";
import { BalanceSheetTables } from "@/components/books/books-tables";

export const metadata: Metadata = { title: "Balance sheet" };

export default function Page({ searchParams }: PageProps<"/books/balance-sheet">) {
  return (
    <Suspense fallback={<Loading />}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

async function Content({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await fresh();
  const sp = await searchParams;
  await requireOwner();
  const today = todayDate();
  const asOf = parseISODate(one(sp, "asOf")) ?? today;
  const r = await booksReport(asOf);
  const { bs } = r;
  const ok = bs.difference === 0;
  const pnlGap = Math.round((bs.profitForYear - r.pnlProfit) * 100) / 100;

  return (
    <>
      <SectionTabs section="books" active="/books/balance-sheet" />
      <PageHeader title="Balance sheet" description={`What the business owns and owes as at ${fmtDate(asOf)} (financial year ${fyLabel(asOf)}).`}>
        <AsOfFilter value={toISODate(asOf)} today={toISODate(today)} />
        <ExcelLink kind="books/balance-sheet" />
      </PageHeader>
      <KpiGrid>
        <Kpi label="Total assets" value={money(bs.totalAssets)} icon={<Wallet />} accent="blue" />
        <Kpi label="Capital and liabilities" value={money(bs.totalLiabilities)} icon={<Landmark />} accent="violet" />
        <Kpi label="Profit this year" value={money(bs.profitForYear)} icon={<TrendingUp />} accent={bs.profitForYear >= 0 ? "green" : "red"} tone={bs.profitForYear < 0 ? "bad" : undefined} />
        <Kpi label="Difference" value={money(bs.difference)} sub={ok ? "Balanced" : "Check the entries"} icon={<Scale />} accent={ok ? "green" : "red"} tone={ok ? undefined : "bad"} />
      </KpiGrid>
      <Panel title="Balance sheet" contentClassName="px-0 md:px-2 lg:px-4">
        <BalanceSheetTables bs={bs} asOf={asOf} />
        {pnlGap !== 0 && (
          <p className="px-2 pt-3 text-sm text-red-600 sm:px-0 dark:text-red-400" data-pnl-gap>
            The profit for the year here differs from the Profit &amp; Loss page by {money(pnlGap)}. An entry does not add up (for example a bill
            whose total is not its taxable value plus tax and round-off).
          </p>
        )}
        <p className="px-2 pt-3 text-xs leading-relaxed text-muted-foreground sm:px-0">
          Closing stock is valued the same way as on the Profit &amp; Loss page. GST collected and GST credit are set off against each other.
          Fixed assets are shown after depreciation. Without capital and bank accounts in Books, the difference in opening balances and cash
          by payment mode stand in for them.
        </p>
      </Panel>
    </>
  );
}
