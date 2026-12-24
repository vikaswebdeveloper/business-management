import { Suspense } from "react";
import type { Metadata } from "next";
import { PageHeader, Panel, TableWrap } from "@/components/layout/page";
import { Loading } from "@/components/layout/loading";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toISODate } from "@/lib/dates";
import { daysLate, dueDateOf, isReturnType, parsePeriodCode, returnLabel, type ReturnType } from "@/lib/gst-filing";
import { fyOptions } from "@/lib/gst-math";
import { num } from "@/lib/queries";
import { listFilings } from "@/lib/gst-round2";
import { GstTabs, Num, Period, dateText, gstPage, type SP } from "../_parts/common";
import { MarkFiledForm, UnmarkFiledButton } from "../_parts/filing-forms";

export const metadata: Metadata = { title: "Filed GST returns" };

export default function Page({ searchParams }: PageProps<"/gst/filings">) {
  return (
    <Suspense fallback={<Loading />}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

const REGULAR: ReturnType[] = ["GSTR1", "IFF", "GSTR3B", "GSTR9", "GSTR9C", "ITC04"];
const COMPOSITION: ReturnType[] = ["CMP08", "GSTR4", "ITC04"];

async function Content({ searchParams }: { searchParams: Promise<SP> }) {
  const { period, today, composition } = await gstPage(searchParams);
  const filings = await listFilings();
  return (
    <div data-gst-filings>
      <PageHeader title="Filed returns" description="Mark each return as filed on the GST portal. Invoices and credit notes of a filed GSTR-1 can then only be amended, not deleted or cancelled.">
        <Period period={period} today={today} />
      </PageHeader>
      <GstTabs active="/gst/filings" period={period} composition={composition} />

      <Panel title="Mark a return as filed" className="mb-5">
        <MarkFiledForm years={fyOptions(today)} fy={period.fy} today={toISODate(today)} types={composition ? COMPOSITION : REGULAR} />
      </Panel>

      <Panel title="Filing register">
        <TableWrap>
          <Table data-filing-register>
            <TableHeader>
              <TableRow>
                <TableHead>Return</TableHead>
                <TableHead>Period</TableHead>
                <TableHead>Due on</TableHead>
                <TableHead>Filed on</TableHead>
                <TableHead className="text-right">Days late</TableHead>
                <TableHead>ARN</TableHead>
                <TableHead className="text-right">Tax paid</TableHead>
                <TableHead className="text-right">Interest</TableHead>
                <TableHead className="text-right">Late fee</TableHead>
                <TableHead className="w-24" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {filings.length === 0 && (
                <TableRow>
                  <TableCell colSpan={10} className="py-8 text-center text-muted-foreground">
                    No returns marked as filed yet.
                  </TableCell>
                </TableRow>
              )}
              {filings.map((f) => {
                const p = parsePeriodCode(f.period);
                const due = isReturnType(f.returnType) ? dueDateOf(f.returnType, f.period) : null;
                const late = due ? daysLate(due, f.filedAt) : 0;
                const label = `${returnLabel(f.returnType)} for ${p?.label ?? f.period}`;
                return (
                  <TableRow key={f.id} data-filing={`${f.returnType}:${f.period}`}>
                    <TableCell className="font-medium">{returnLabel(f.returnType)}</TableCell>
                    <TableCell>{p?.label ?? f.period}</TableCell>
                    <TableCell className="whitespace-nowrap">{dateText(due)}</TableCell>
                    <TableCell className="whitespace-nowrap">{dateText(f.filedAt)}</TableCell>
                    <TableCell className={late ? "text-right text-red-600 tabular-nums dark:text-red-400" : "text-right tabular-nums"}>{late || "-"}</TableCell>
                    <TableCell className="font-mono text-xs">{f.arn ?? ""}</TableCell>
                    <Num v={num(f.taxPaid)} />
                    <Num v={num(f.interest)} />
                    <Num v={num(f.lateFee)} />
                    <TableCell className="text-right">
                      <UnmarkFiledButton id={f.id} label={label} />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableWrap>
      </Panel>
    </div>
  );
}
