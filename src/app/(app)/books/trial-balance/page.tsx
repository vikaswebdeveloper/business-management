import { Suspense } from "react";
import type { Metadata } from "next";
import { Scale } from "lucide-react";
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
import { TrialBalanceTable } from "@/components/books/books-tables";

export const metadata: Metadata = { title: "Trial balance" };

export default function Page({ searchParams }: PageProps<"/books/trial-balance">) {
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
  const ok = r.tb.difference === 0;

  return (
    <>
      <SectionTabs section="books" active="/books/trial-balance" />
      <PageHeader
        title="Trial balance"
        description={`Every ledger as at ${fmtDate(asOf)}, for the financial year ${fyLabel(asOf)}: balance sheet ledgers at their balance, income and expenses for the year, earlier years' profit as one line.`}
      >
        <AsOfFilter value={toISODate(asOf)} today={toISODate(today)} />
        <ExcelLink kind="books/trial-balance" />
      </PageHeader>
      <KpiGrid>
        <Kpi label="Total debit" value={money(r.tb.debit)} icon={<Scale />} accent="blue" />
        <Kpi label="Total credit" value={money(r.tb.credit)} icon={<Scale />} accent="violet" />
        <Kpi
          label="Difference"
          value={money(r.tb.difference)}
          sub={ok ? "The books agree" : "Check the entries"}
          icon={<Scale />}
          accent={ok ? "green" : "red"}
          tone={ok ? undefined : "bad"}
        />
      </KpiGrid>
      <Panel title="Trial balance" contentClassName="px-0 md:px-2 lg:px-4">
        <TrialBalanceTable tb={r.tb} />
        <p className="px-2 pt-3 text-xs leading-relaxed text-muted-foreground sm:px-0">
          Opening stock is the stock at the start of the year; the closing stock goes to the balance sheet. Cash and bank are split by the
          payment mode chosen on each entry. Stock loss and the cost of goods sold are worked out from the stock, not posted as ledgers.
        </p>
      </Panel>
    </>
  );
}
