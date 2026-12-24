import { Suspense } from "react";
import type { Metadata } from "next";
import { PageHeader, Panel, TableWrap } from "@/components/layout/page";
import { Loading } from "@/components/layout/loading";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { loadYear } from "@/lib/gst-round2";
import { GstTabs, Num, Period, gstPage, periodQs, type SP } from "../_parts/common";

export const metadata: Metadata = { title: "GSTR-9C" };

export default function Page({ searchParams }: PageProps<"/gst/gstr9c">) {
  return (
    <Suspense fallback={<Loading />}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

async function Content({ searchParams }: { searchParams: Promise<SP> }) {
  const { period, today, composition } = await gstPage(searchParams);
  const { g9c } = await loadYear(period.fy);
  const cls = "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border bg-card px-3 text-sm font-medium shadow-xs hover:bg-muted";
  return (
    <div data-gstr9c>
      <PageHeader
        title="GSTR-9C (reconciliation statement)"
        description={`Figures in your books for FY ${period.fy} next to what GSTR-9 reports. Required when turnover is over Rs 5 crore; explain every difference before filing.`}
      >
        <Period period={period} today={today} />
        <a className={cls} href={`/export/gst/gstr9c?${periodQs(period)}`} download data-gst-excel>
          Excel
        </a>
      </PageHeader>
      <GstTabs active="/gst/gstr9c" period={period} composition={composition} />
      <Panel title="Reconciliation worksheet">
        <TableWrap>
          <Table data-gst-table data-gstr9c-table>
            <TableHeader>
              <TableRow>
                <TableHead>Item</TableHead>
                <TableHead className="text-right">As per books</TableHead>
                <TableHead className="text-right">As per GSTR-9</TableHead>
                <TableHead className="text-right">Difference</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {g9c.map((r) => (
                <TableRow key={r.label}>
                  <TableCell>{r.label}</TableCell>
                  <Num v={r.books} />
                  <Num v={r.returns} />
                  <Num v={r.diff} className={r.diff ? "font-medium" : undefined} />
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableWrap>
        <p className="mt-3 text-sm text-muted-foreground">
          Books here means the entries in this app. If your audited accounts differ (for example unbilled revenue, advances or year-end adjustments), add those differences on the portal.
        </p>
      </Panel>
    </div>
  );
}
