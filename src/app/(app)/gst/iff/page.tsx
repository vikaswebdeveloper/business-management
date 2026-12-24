import { Suspense } from "react";
import type { Metadata } from "next";
import { PageHeader, Panel } from "@/components/layout/page";
import { Loading } from "@/components/layout/loading";
import { money } from "@/lib/money";
import { buildGstr1 } from "@/lib/gst-math";
import { IFF_LIMIT, isIffMonth } from "@/lib/gst-amend";
import { loadGst } from "@/lib/gst-reports";
import { amendmentsFor } from "@/lib/gst-round2";
import { AmendmentPanels, amendmentCount } from "../_parts/amendments";
import { DocList } from "../_parts/doc-list";
import { Downloads, GstTabs, Period, gstPage, type SP } from "../_parts/common";

export const metadata: Metadata = { title: "IFF" };

export default function Page({ searchParams }: PageProps<"/gst/iff">) {
  return (
    <Suspense fallback={<Loading />}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

async function Content({ searchParams }: { searchParams: Promise<SP> }) {
  const { period, ctx, today, composition } = await gstPage(searchParams);
  const ok = period.kind === "month" && isIffMonth(period.index);
  const [data, am] = ok ? await Promise.all([loadGst(period), amendmentsFor(period)]) : [null, null];
  const g = data ? buildGstr1(data.sales, data.creditNotes, ctx.sellerState) : null;
  const b2bValue = g ? g.b2b.reduce((s, d) => s + d.total, 0) : 0;
  return (
    <div data-gst-iff>
      <PageHeader title="IFF (invoice furnishing facility)" description={`For quarterly filers: report B2B invoices of ${period.label} so your buyers get the credit in their GSTR-2B every month.`}>
        <Period period={period} today={today} />
        {ok && <Downloads report="iff" period={period} />}
      </PageHeader>
      <GstTabs active="/gst/iff" period={period} composition={composition} />
      {!ok || !g || !am ? (
        <Panel>
          <p className="text-sm">IFF is filed for the first and second month of a quarter (April, May, July, August, October, November, January, February). For the third month, file the quarterly GSTR-1.</p>
        </Panel>
      ) : (
        <>
          {b2bValue > IFF_LIMIT && (
            <Panel className="mb-5">
              <p className="text-sm text-amber-700 dark:text-amber-400" role="status">
                B2B invoices this month total {money(b2bValue)}, over the IFF limit of {money(IFF_LIMIT)}. Report the rest in the quarterly GSTR-1.
              </p>
            </Panel>
          )}
          <Panel title="B2B invoices (4A, 4B, 6B, 6C)" className="mb-5">
            <DocList docs={g.b2b} label="Invoice no." />
          </Panel>
          <Panel title="Credit notes to registered buyers (9B)" className="mb-5">
            <DocList docs={g.cdnr} label="Note no." />
          </Panel>
          {amendmentCount(am) > 0 && <AmendmentPanels am={{ ...am, b2cla: [], other: [] }} />}
        </>
      )}
    </div>
  );
}
