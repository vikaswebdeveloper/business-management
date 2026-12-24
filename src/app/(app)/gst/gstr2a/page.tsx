import { Suspense } from "react";
import type { Metadata } from "next";
import { PageHeader, Panel } from "@/components/layout/page";
import { Loading } from "@/components/layout/loading";
import { booksFor2b, loadGst } from "@/lib/gst-reports";
import { GstTabs, Period, gstPage, type SP } from "../_parts/common";
import { ReconcileView } from "../reconcile/reconcile-view";

export const metadata: Metadata = { title: "Match GSTR-2A" };

export default function Page({ searchParams }: PageProps<"/gst/gstr2a">) {
  return (
    <Suspense fallback={<Loading />}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

async function Content({ searchParams }: { searchParams: Promise<SP> }) {
  const { period, today, composition } = await gstPage(searchParams);
  const data = await loadGst(period);
  const books = booksFor2b(data.purchases).map((b) => ({ ...b, date: b.date.toISOString() }));
  return (
    <div data-gst-reconcile-2a>
      <PageHeader
        title="Match GSTR-2A"
        description={`Compare GSTR-2A (it keeps changing as suppliers file late, unlike 2B) with your purchases for ${period.label}, to chase suppliers who have not filed.`}
      >
        <Period period={period} today={today} />
      </PageHeader>
      <GstTabs active="/gst/gstr2a" period={period} composition={composition} />
      <Panel>
        <ReconcileView books={books} kind="2A" />
      </Panel>
    </div>
  );
}
