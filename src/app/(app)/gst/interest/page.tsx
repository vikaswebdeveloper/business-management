import { Suspense } from "react";
import type { Metadata } from "next";
import { PageHeader, Panel, TableWrap } from "@/components/layout/page";
import { Loading } from "@/components/layout/loading";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toISODate } from "@/lib/dates";
import { money } from "@/lib/money";
import { daysLate, dueDateOf, isReturnType, lateFee, lateInterest, parsePeriodCode, returnLabel } from "@/lib/gst-filing";
import { num } from "@/lib/queries";
import { listFilings, previousYearTurnover } from "@/lib/gst-round2";
import { GstTabs, Num, Period, dateText, gstPage, type SP } from "../_parts/common";
import { InterestCalculator } from "../_parts/filing-forms";

export const metadata: Metadata = { title: "Interest and late fee" };

export default function Page({ searchParams }: PageProps<"/gst/interest">) {
  return (
    <Suspense fallback={<Loading />}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

/** Returns that pay tax: interest runs on their cash tax when paid after the due date. */
const PAYS_TAX = new Set(["GSTR3B", "CMP08", "GSTR4"]);

async function Content({ searchParams }: { searchParams: Promise<SP> }) {
  const { period, today, composition } = await gstPage(searchParams);
  const [filings, turnover] = await Promise.all([listFilings(), previousYearTurnover(today)]);
  const rows = filings
    .filter((f) => isReturnType(f.returnType))
    .map((f) => {
      const type = f.returnType as Parameters<typeof dueDateOf>[0];
      const due = dueDateOf(type, f.period);
      const days = due ? daysLate(due, f.filedAt) : 0;
      const interest = due && PAYS_TAX.has(type) ? lateInterest(num(f.taxPaid), due, f.filedAt) : 0;
      const fee = lateFee(type, days, { turnover });
      return { f, due, days, interest, fee: fee.total, paidInterest: num(f.interest), paidFee: num(f.lateFee) };
    });
  const short = rows.filter((r) => r.interest > r.paidInterest + 1 || r.fee > r.paidFee + 1);
  return (
    <div data-gst-interest>
      <PageHeader title="Interest and late fee" description="Interest at 18% a year on tax paid late (section 50) and the late fee for returns filed after the due date (section 47).">
        <Period period={period} today={today} />
      </PageHeader>
      <GstTabs active="/gst/interest" period={period} composition={composition} />

      <Panel title="Calculator" className="mb-5">
        <InterestCalculator today={toISODate(today)} />
      </Panel>

      <Panel
        title="Filed returns"
        description={`Worked out from the Filed returns register. Late fees use last year's turnover of ${money(turnover)} and assume the return was not a nil return.`}
      >
        {short.length > 0 && (
          <p className="mb-3 text-sm text-amber-700 dark:text-amber-400" role="status" data-interest-short>
            {short.length === 1 ? "One return shows" : `${short.length} returns show`} less interest or late fee paid than worked out here. Check them on the portal.
          </p>
        )}
        <TableWrap>
          <Table data-gst-table data-interest-table>
            <TableHeader>
              <TableRow>
                <TableHead>Return</TableHead>
                <TableHead>Period</TableHead>
                <TableHead>Due on</TableHead>
                <TableHead>Filed on</TableHead>
                <TableHead className="text-right">Days late</TableHead>
                <TableHead className="text-right">Tax paid</TableHead>
                <TableHead className="text-right">Interest due</TableHead>
                <TableHead className="text-right">Interest paid</TableHead>
                <TableHead className="text-right">Late fee due</TableHead>
                <TableHead className="text-right">Late fee paid</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={10} className="py-8 text-center text-muted-foreground">
                    No returns marked as filed yet.
                  </TableCell>
                </TableRow>
              )}
              {rows.map((r) => (
                <TableRow key={r.f.id}>
                  <TableCell className="font-medium">{returnLabel(r.f.returnType)}</TableCell>
                  <TableCell>{parsePeriodCode(r.f.period)?.label ?? r.f.period}</TableCell>
                  <TableCell className="whitespace-nowrap">{dateText(r.due)}</TableCell>
                  <TableCell className="whitespace-nowrap">{dateText(r.f.filedAt)}</TableCell>
                  <TableCell className="text-right tabular-nums">{r.days || "-"}</TableCell>
                  <Num v={num(r.f.taxPaid)} />
                  <Num v={r.interest} className="font-medium" />
                  <Num v={r.paidInterest} />
                  <Num v={r.fee} className="font-medium" />
                  <Num v={r.paidFee} />
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableWrap>
      </Panel>
    </div>
  );
}
