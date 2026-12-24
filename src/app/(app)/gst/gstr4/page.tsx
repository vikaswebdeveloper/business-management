import { Suspense } from "react";
import type { Metadata } from "next";
import { PageHeader, Panel, TableWrap } from "@/components/layout/page";
import { Loading } from "@/components/layout/loading";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cmp08, makePeriod, partyRegister } from "@/lib/gst-math";
import { loadGst } from "@/lib/gst-reports";
import { isValidGstin } from "@/lib/gst";
import { GstTabs, Num, Period, compositionRate, gstPage, type SP, sgstName } from "../_parts/common";
import { RatePicker } from "../_parts/rate-picker";

export const metadata: Metadata = { title: "GSTR-4" };

export default function Page({ searchParams }: PageProps<"/gst/gstr4">) {
  return (
    <Suspense fallback={<Loading />}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

async function Content({ searchParams }: { searchParams: Promise<SP> }) {
  const g = await gstPage(searchParams);
  const rate = compositionRate(g.sp);
  const quarters = [1, 2, 3, 4].map((q) => makePeriod(g.period.fy, `Q${q}`)!);
  const year = { ...quarters[0], to: quarters[3].to };
  const [all, ...byQuarter] = await Promise.all([loadGst(year), ...quarters.map((q) => loadGst(q))]);
  const rows = byQuarter.map((d, i) => ({ q: quarters[i], c: cmp08(d.sales, d.creditNotes, d.purchases, Number(rate)) }));
  const fromRegistered = partyRegister(all.purchases.filter((p) => isValidGstin(p.gstin)), all.debitNotes.filter((p) => isValidGstin(p.gstin)));
  const fromUnregistered = partyRegister(all.purchases.filter((p) => !isValidGstin(p.gstin)), all.debitNotes.filter((p) => !isValidGstin(p.gstin)));
  const total = (xs: { txval: number }[]) => xs.reduce((s, x) => s + x.txval, 0);

  return (
    <div data-gst-gstr4>
      <PageHeader title="GSTR-4" description={`Annual return for composition dealers, financial year ${g.period.fy}. Due on 30 April after the year ends.`}>
        <Period period={g.period} today={g.today} />
        <RatePicker rate={rate} />
      </PageHeader>
      <GstTabs active="/gst/gstr4" period={g.period} composition={g.composition} />
      <Panel title="6. Tax on outward supplies, quarter by quarter (as paid in CMP-08)" className="mb-5">
        <TableWrap>
          <Table data-gst-table>
            <TableHeader>
              <TableRow>
                <TableHead>Quarter</TableHead>
                <TableHead className="text-right">Turnover</TableHead>
                <TableHead className="text-right">CGST</TableHead>
                <TableHead className="text-right">{sgstName()}</TableHead>
                <TableHead className="text-right">Reverse charge tax</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map(({ q, c }) => (
                <TableRow key={q.key}>
                  <TableCell>{q.label}</TableCell>
                  <Num v={c.turnover} />
                  <Num v={c.cgst} />
                  <Num v={c.sgst} />
                  <Num v={c.reverseCharge.iamt + c.reverseCharge.camt + c.reverseCharge.samt + c.reverseCharge.csamt} />
                </TableRow>
              ))}
              <TableRow>
                <TableCell className="font-medium">Year</TableCell>
                <Num v={rows.reduce((s, r) => s + r.c.turnover, 0)} className="font-medium" />
                <Num v={rows.reduce((s, r) => s + r.c.cgst, 0)} className="font-medium" />
                <Num v={rows.reduce((s, r) => s + r.c.sgst, 0)} className="font-medium" />
                <Num v={rows.reduce((s, r) => s + r.c.reverseCharge.iamt + r.c.reverseCharge.camt + r.c.reverseCharge.samt + r.c.reverseCharge.csamt, 0)} className="font-medium" />
              </TableRow>
            </TableBody>
          </Table>
        </TableWrap>
      </Panel>
      <Panel title="4. Inward supplies (purchases)">
        <TableWrap>
          <Table data-gst-table>
            <TableHeader>
              <TableRow>
                <TableHead>From</TableHead>
                <TableHead className="text-right">Suppliers</TableHead>
                <TableHead className="text-right">Taxable value</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow>
                <TableCell>4A. Registered suppliers</TableCell>
                <TableCell className="text-right tabular-nums">{fromRegistered.length}</TableCell>
                <Num v={total(fromRegistered)} />
              </TableRow>
              <TableRow>
                <TableCell>4C. Unregistered suppliers</TableCell>
                <TableCell className="text-right tabular-nums">{fromUnregistered.length}</TableCell>
                <Num v={total(fromUnregistered)} />
              </TableRow>
            </TableBody>
          </Table>
        </TableWrap>
      </Panel>
    </div>
  );
}
