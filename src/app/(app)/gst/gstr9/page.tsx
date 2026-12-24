import { Suspense } from "react";
import type { Metadata } from "next";
import { PageHeader, Panel, TableWrap } from "@/components/layout/page";
import { Loading } from "@/components/layout/loading";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { gstr9Lines } from "@/lib/gst-annual";
import type { Heads, HsnRow } from "@/lib/gst-math";
import { loadYear } from "@/lib/gst-round2";
import { GstTabs, Num, Period, TaxCells, gstPage, periodQs, sgstName, taxHeads, type SP } from "../_parts/common";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "GSTR-9" };

export default function Page({ searchParams }: PageProps<"/gst/gstr9">) {
  return (
    <Suspense fallback={<Loading />}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

function HsnPanel({ title, rows }: { title: string; rows: HsnRow[] }) {
  return (
    <Panel title={title} className="mb-5">
      <TableWrap>
        <Table data-gst-table>
          <TableHeader>
            <TableRow>
              {["HSN", "Description", "Unit", "Quantity", "Rate"].map((h) => (
                <TableHead key={h}>{h}</TableHead>
              ))}
              {taxHeads().map((h) => (
                <TableHead key={h} className="text-right">
                  {h}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={10} className="py-8 text-center text-muted-foreground">
                  Nothing to report.
                </TableCell>
              </TableRow>
            )}
            {rows.map((h) => (
              <TableRow key={`${h.hsn}-${h.uqc}-${h.rt}`}>
                <TableCell className="font-mono">{h.hsn || <span className="text-amber-600">missing</span>}</TableCell>
                <TableCell>{h.desc}</TableCell>
                <TableCell>{h.uqc}</TableCell>
                <TableCell className="text-right tabular-nums">{h.qty}</TableCell>
                <TableCell className="text-right">{h.rt}%</TableCell>
                <TaxCells t={h} />
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableWrap>
    </Panel>
  );
}

async function Content({ searchParams }: { searchParams: Promise<SP> }) {
  const { period, today, composition } = await gstPage(searchParams);
  const { g9 } = await loadYear(period.fy);
  const heads: [keyof Heads, string][] = [
    ["i", "IGST"],
    ["c", "CGST"],
    ["s", sgstName()],
    ["cs", "Cess"],
  ];
  const cls = "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border bg-card px-3 text-sm font-medium shadow-xs hover:bg-muted";
  return (
    <div data-gstr9>
      <PageHeader title="GSTR-9 (annual return)" description={`Annual return for FY ${period.fy}, built from the year's sales, notes, purchases and expenses. Check it against your monthly returns before filing.`}>
        <Period period={period} today={today} />
        <a className={cls} href={`/export/gst/gstr9?${periodQs(period)}`} download data-gst-excel>
          Excel
        </a>
      </PageHeader>
      <GstTabs active="/gst/gstr9" period={period} composition={composition} />
      {composition && (
        <Panel className="mb-5">
          <p className="text-sm">Composition dealers file GSTR-4 as their annual return, not GSTR-9.</p>
        </Panel>
      )}
      {gstr9Lines(g9).map((part) => (
        <Panel key={part.title} title={part.title} className="mb-5">
          <TableWrap>
            <Table data-gst-table data-gstr9-table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-12">Row</TableHead>
                  <TableHead>Nature of supplies</TableHead>
                  {taxHeads().map((h) => (
                    <TableHead key={h} className="text-right">
                      {h}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {part.lines.map((l) => (
                  <TableRow key={l.key} data-row={l.key} className={cn(l.bold && "font-medium")}>
                    <TableCell>{l.key}</TableCell>
                    <TableCell className="min-w-64">{l.label}</TableCell>
                    <TaxCells t={l.t} />
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableWrap>
        </Panel>
      ))}
      <Panel title="9 Tax paid as declared in returns" className="mb-5">
        <TableWrap>
          <Table data-gst-table>
            <TableHeader>
              <TableRow>
                <TableHead>Tax</TableHead>
                <TableHead className="text-right">Tax payable</TableHead>
                <TableHead className="text-right">Paid in cash</TableHead>
                <TableHead className="text-right">Paid through ITC</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {heads.map(([k, label]) => (
                <TableRow key={k}>
                  <TableCell>{label}</TableCell>
                  <Num v={g9.t9.payable[k]} />
                  <Num v={g9.t9.cash[k]} />
                  <Num v={g9.t9.itc[k]} />
                </TableRow>
              ))}
              <TableRow>
                <TableCell>Interest</TableCell>
                <Num v={g9.t9.interest} />
                <Num v={g9.t9.interest} />
                <TableCell />
              </TableRow>
              <TableRow>
                <TableCell>Late fee</TableCell>
                <Num v={g9.t9.lateFee} />
                <Num v={g9.t9.lateFee} />
                <TableCell />
              </TableRow>
            </TableBody>
          </Table>
        </TableWrap>
        <p className="mt-2 text-xs text-muted-foreground">Interest and late fee come from the Filed returns register.</p>
      </Panel>
      <HsnPanel title="17 HSN summary of outward supplies" rows={g9.hsnOut} />
      <HsnPanel title="18 HSN summary of inward supplies" rows={g9.hsnIn} />
    </div>
  );
}
