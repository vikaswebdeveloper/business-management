import { Suspense } from "react";
import type { Metadata } from "next";
import { PageHeader, Panel, TableWrap } from "@/components/layout/page";
import { Loading } from "@/components/layout/loading";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cmp08, makePeriod, quarterOfMonth } from "@/lib/gst-math";
import { loadGst } from "@/lib/gst-reports";
import { Downloads, GstTabs, Num, Period, compositionRate, gstPage, type SP, sgstName } from "../_parts/common";
import { RatePicker } from "../_parts/rate-picker";

export const metadata: Metadata = { title: "CMP-08" };

export default function Page({ searchParams }: PageProps<"/gst/cmp08">) {
  return (
    <Suspense fallback={<Loading />}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

async function Content({ searchParams }: { searchParams: Promise<SP> }) {
  const g = await gstPage(searchParams);
  // CMP-08 is quarterly: a month picks its quarter
  const period = g.period.kind === "quarter" ? g.period : makePeriod(g.period.fy, `Q${quarterOfMonth(g.period.index)}`)!;
  const rate = compositionRate(g.sp);
  const data = await loadGst(period);
  const c = cmp08(data.sales, data.creditNotes, data.purchases, Number(rate));
  return (
    <div data-gst-cmp08>
      <PageHeader title="CMP-08" description={`Quarterly statement and payment under the composition scheme for ${period.label}.`}>
        <Period period={period} today={g.today} />
        <RatePicker rate={rate} />
        <Downloads report="cmp08" period={period} json={false} extra={{ rate }} />
      </PageHeader>
      <GstTabs active="/gst/cmp08" period={period} composition={g.composition} />
      <Panel title="Summary of self-assessed liability">
        <TableWrap>
          <Table data-gst-table>
            <TableHeader>
              <TableRow>
                <TableHead>Description</TableHead>
                <TableHead className="text-right">Value</TableHead>
                <TableHead className="text-right">IGST</TableHead>
                <TableHead className="text-right">CGST</TableHead>
                <TableHead className="text-right">{sgstName()}</TableHead>
                <TableHead className="text-right">Cess</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow>
                <TableCell>1. Outward supplies (including exempt), at {rate}%</TableCell>
                <Num v={c.turnover} />
                <Num v={0} />
                <Num v={c.cgst} />
                <Num v={c.sgst} />
                <Num v={0} />
              </TableRow>
              <TableRow>
                <TableCell>2. Inward supplies liable to reverse charge</TableCell>
                <Num v={c.reverseCharge.txval} />
                <Num v={c.reverseCharge.iamt} />
                <Num v={c.reverseCharge.camt} />
                <Num v={c.reverseCharge.samt} />
                <Num v={c.reverseCharge.csamt} />
              </TableRow>
              <TableRow>
                <TableCell className="font-medium">3. Tax payable (1 + 2)</TableCell>
                <TableCell />
                <Num v={c.reverseCharge.iamt} className="font-medium" />
                <Num v={c.cgst + c.reverseCharge.camt} className="font-medium" />
                <Num v={c.sgst + c.reverseCharge.samt} className="font-medium" />
                <Num v={c.reverseCharge.csamt} className="font-medium" />
              </TableRow>
            </TableBody>
          </Table>
        </TableWrap>
        <p className="mt-3 text-sm text-muted-foreground">Composition dealers pay this tax in cash; input tax credit cannot be used.</p>
      </Panel>
    </div>
  );
}
