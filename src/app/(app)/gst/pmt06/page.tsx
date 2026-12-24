import { Suspense } from "react";
import type { Metadata } from "next";
import { PageHeader, Panel, TableWrap } from "@/components/layout/page";
import { Loading } from "@/components/layout/loading";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { parseISODate } from "@/lib/dates";
import { buildGstr3b, cmp08, makePeriod, quarterOfMonth, type Heads } from "@/lib/gst-math";
import { daysLate, dueDateOf, lateFee, lateInterest, monthCode } from "@/lib/gst-filing";
import { applyItcAdjustments } from "@/lib/gst-itc";
import { loadGst } from "@/lib/gst-reports";
import { itcAdjustments, previousYearTurnover } from "@/lib/gst-round2";
import { db } from "@/lib/db";
import { GstTabs, Num, Period, compositionRate, dateText, gstPage, one, sgstName, type SP } from "../_parts/common";
import { PrintButton } from "../_parts/filing-forms";

export const metadata: Metadata = { title: "Challan (PMT-06)" };

export default function Page({ searchParams }: PageProps<"/gst/pmt06">) {
  return (
    <Suspense fallback={<Loading />}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

const KEYS: (keyof Heads)[] = ["i", "c", "s", "cs"];

async function Content({ searchParams }: { searchParams: Promise<SP> }) {
  const { sp, period: picked, ctx, today, composition } = await gstPage(searchParams);
  // CMP-08 is quarterly: a month picks its quarter
  const period = composition && picked.kind === "month" ? makePeriod(picked.fy, `Q${quarterOfMonth(picked.index)}`)! : picked;
  const code = period.kind === "month" ? monthCode(period.from) : `FY${period.fy}-Q${period.index}`;
  const returnType = composition ? "CMP08" : "GSTR3B";
  const payOn = parseISODate(one(sp, "pay") ?? "") ?? today;
  const [data, adj, turnover, filing] = await Promise.all([
    loadGst(period),
    itcAdjustments(period),
    previousYearTurnover(period.from),
    db.gstFiling.findFirst({ where: { returnType, period: code }, select: { filedAt: true } }),
  ]);

  let tax: Heads;
  let liability = 0;
  if (composition) {
    const c = cmp08(data.sales, data.creditNotes, data.purchases, Number(compositionRate(sp)));
    tax = { i: c.reverseCharge.iamt, c: c.cgst + c.reverseCharge.camt, s: c.sgst + c.reverseCharge.samt, cs: c.reverseCharge.csamt };
    liability = c.totalPayable;
  } else {
    const r = applyItcAdjustments(buildGstr3b(data, ctx.sellerState), adj);
    tax = { i: r.setOff.cash.i + r.reverseChargeCash.i, c: r.setOff.cash.c + r.reverseChargeCash.c, s: r.setOff.cash.s + r.reverseChargeCash.s, cs: r.setOff.cash.cs + r.reverseChargeCash.cs };
    liability = r.setOff.liability.i + r.setOff.liability.c + r.setOff.liability.s + r.setOff.liability.cs;
  }
  const due = dueDateOf(returnType, code)!;
  const interest: Heads = { i: lateInterest(tax.i, due, payOn), c: lateInterest(tax.c, due, payOn), s: lateInterest(tax.s, due, payOn), cs: lateInterest(tax.cs, due, payOn) };
  const fee = composition ? null : lateFee("GSTR3B", daysLate(due, filing?.filedAt ?? payOn), { turnover, nil: liability === 0 });
  const feeBy: Heads = { i: 0, c: fee?.cgst ?? 0, s: fee?.sgst ?? 0, cs: 0 };
  const name: Record<keyof Heads, string> = { i: "IGST", c: "CGST", s: sgstName(), cs: "Cess" };
  const total = (h: keyof Heads) => tax[h] + interest[h] + feeBy[h];
  const sum = (o: Heads) => o.i + o.c + o.s + o.cs;

  return (
    <div data-gst-pmt06>
      <PageHeader title="Challan (PMT-06)" description={`What to pay in cash for ${period.label}, head by head, to create the challan on the GST portal.`}>
        <Period period={picked} today={today} />
        <PrintButton />
      </PageHeader>
      <GstTabs active="/gst/pmt06" period={picked} composition={composition} />
      <Panel
        title={`${composition ? "CMP-08" : "GSTR-3B"} for ${period.label}`}
        description={`Due on ${dateText(due)}${filing ? `, filed on ${dateText(filing.filedAt)}` : ""}. Interest is worked out up to ${dateText(payOn)}; add ?pay=YYYY-MM-DD to the address for another payment date.`}
      >
        <TableWrap>
          <Table data-gst-table data-pmt06>
            <TableHeader>
              <TableRow>
                <TableHead>Head</TableHead>
                <TableHead className="text-right">Tax</TableHead>
                <TableHead className="text-right">Interest</TableHead>
                <TableHead className="text-right">Penalty</TableHead>
                <TableHead className="text-right">Fee</TableHead>
                <TableHead className="text-right">Others</TableHead>
                <TableHead className="text-right">Total</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {KEYS.map((k) => (
                <TableRow key={k} data-head={k}>
                  <TableCell>{name[k]}</TableCell>
                  <Num v={tax[k]} />
                  <Num v={interest[k]} />
                  <Num v={0} />
                  <Num v={feeBy[k]} />
                  <Num v={0} />
                  <Num v={total(k)} className="font-medium" />
                </TableRow>
              ))}
            </TableBody>
            <TableFooter>
              <TableRow>
                <TableCell className="font-medium">Total</TableCell>
                <Num v={sum(tax)} />
                <Num v={sum(interest)} />
                <Num v={0} />
                <Num v={sum(feeBy)} />
                <Num v={0} />
                <Num v={sum(tax) + sum(interest) + sum(feeBy)} className="font-semibold" />
              </TableRow>
            </TableFooter>
          </Table>
        </TableWrap>
        <p className="mt-3 text-sm text-muted-foreground">
          Tax is what remains after using input tax credit, plus reverse charge tax, which is always paid in cash. Pay it before filing; credit in the electronic cash ledger is used first.
        </p>
      </Panel>
    </div>
  );
}
