import { Suspense } from "react";
import type { Metadata } from "next";
import { PageHeader, Panel, TableWrap } from "@/components/layout/page";
import { Loading } from "@/components/layout/loading";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { buildGstr3b } from "@/lib/gst-math";
import { monthCode } from "@/lib/gst-filing";
import type { BillStatus } from "@/lib/gst-itc";
import { loadGst } from "@/lib/gst-reports";
import { itcAdjustments, itcBills } from "@/lib/gst-round2";
import { GstTabs, Num, Period, dateText, gstPage, type SP } from "../_parts/common";
import { ReclaimItcButton, ReverseItcButton, Rule42Form } from "../_parts/filing-forms";

export const metadata: Metadata = { title: "Credit reversals" };

export default function Page({ searchParams }: PageProps<"/gst/itc">) {
  return (
    <Suspense fallback={<Loading />}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

function BillTable({ rows, action, empty }: { rows: BillStatus[]; action: "reverse" | "reclaim" | "none"; empty: string }) {
  return (
    <TableWrap>
      <Table data-gst-table data-itc-bills={action}>
        <TableHeader>
          <TableRow>
            <TableHead>Supplier</TableHead>
            <TableHead>Bill no.</TableHead>
            <TableHead>Date</TableHead>
            <TableHead className="text-right">Days</TableHead>
            <TableHead className="text-right">Bill amount</TableHead>
            <TableHead className="text-right">Unpaid</TableHead>
            <TableHead className="text-right">{action === "reverse" ? "Credit to reverse" : "Credit reversed"}</TableHead>
            {action !== "none" && <TableHead className="w-36" />}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.length === 0 && (
            <TableRow>
              <TableCell colSpan={8} className="py-8 text-center text-muted-foreground">
                {empty}
              </TableCell>
            </TableRow>
          )}
          {rows.map((b) => (
            <TableRow key={b.id} data-bill={b.id}>
              <TableCell>{b.partyName}</TableCell>
              <TableCell>{b.no}</TableCell>
              <TableCell className="whitespace-nowrap">{dateText(b.date)}</TableCell>
              <TableCell className="text-right tabular-nums">{b.ageDays}</TableCell>
              <Num v={b.amount} />
              <Num v={b.unpaid} />
              <Num v={action === "reverse" ? b.toReverse : b.itcReversed} className="font-medium" />
              {action === "reverse" && (
                <TableCell className="text-right">
                  <ReverseItcButton id={b.id} />
                </TableCell>
              )}
              {action === "reclaim" && (
                <TableCell className="text-right">
                  <ReclaimItcButton id={b.id} />
                </TableCell>
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableWrap>
  );
}

async function Content({ searchParams }: { searchParams: Promise<SP> }) {
  const { period, ctx, today, composition } = await gstPage(searchParams);
  const [data, adj, bills] = await Promise.all([loadGst(period), itcAdjustments(period), itcBills(today)]);
  const r = buildGstr3b(data, ctx.sellerState);
  const exempt = r.c.txval + r.e.txval;
  const total = r.a.txval + r.b.txval + r.c.txval + r.e.txval;
  const month = period.kind === "month" ? monthCode(period.from) : null;
  const toReverse = bills.filter((b) => b.toReverse > 0);
  const reclaim = bills.filter((b) => b.reclaimable);
  const pending = bills.filter((b) => b.itcReversed > 0 && !b.reclaimable);
  return (
    <div data-gst-itc>
      <PageHeader title="Credit reversals" description="Input tax credit you must give back: common credit used for exempt supplies (rules 42 and 43), and bills not paid within 180 days (rule 37).">
        <Period period={period} today={today} />
      </PageHeader>
      <GstTabs active="/gst/itc" period={period} composition={composition} />

      <Panel title={`Rules 42 and 43: common credit for ${period.label}`} description="Filled in from this period: net credit as common credit, exempt, nil and non-GST sales as exempt turnover. Change them if only part of your credit is common." className="mb-5">
        <Rule42Form month={month} monthLabel={period.label} common={r.itcNet} exempt={exempt} total={total} recorded={adj.rule42} />
      </Panel>

      <Panel title="Bills unpaid after 180 days" description="Payments to each supplier settle their oldest bills first. Reverse the credit in proportion to the unpaid part; it goes into GSTR-3B table 4 (B)(2) of this month." className="mb-5">
        <BillTable rows={toReverse} action="reverse" empty="No bill with credit is unpaid for more than 180 days." />
      </Panel>

      <Panel title="Paid after reversing: reclaim the credit" description="These bills are now paid in full. Reclaiming adds the credit back in GSTR-3B table 4 (A)(5) and shows it in 4 (D)(1)." className="mb-5">
        <BillTable rows={reclaim} action="reclaim" empty="Nothing to reclaim." />
      </Panel>

      <Panel title="Credit reversed, still unpaid">
        <BillTable rows={pending} action="none" empty="No reversed credit is waiting for payment." />
      </Panel>
    </div>
  );
}
