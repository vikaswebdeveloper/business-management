import { Suspense } from "react";
import type { Metadata } from "next";
import { PageHeader, Panel } from "@/components/layout/page";
import { Loading } from "@/components/layout/loading";
import { booksFor2b, loadGst } from "@/lib/gst-reports";
import { GstTabs, Period, gstPage, type SP } from "../_parts/common";
import { ReconcileView } from "./reconcile-view";

export const metadata: Metadata = { title: "Match GSTR-2B" };

export default function Page({ searchParams }: PageProps<"/gst/reconcile">) {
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
    <div data-gst-reconcile>
      <PageHeader
        title="Match GSTR-2B"
        description={`Compare the purchase invoices your suppliers filed (GSTR-2B) with your purchases for ${period.label}, so you claim only the credit you are sure of.`}
      >
        <Period period={period} today={today} />
      </PageHeader>
      <GstTabs active="/gst/reconcile" period={period} composition={composition} />
      <Panel>
        <ReconcileView books={books} />
      </Panel>
    </div>
  );
}
