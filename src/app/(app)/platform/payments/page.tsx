import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { IndianRupee, Receipt } from "lucide-react";
import { rawDb } from "@/lib/db-raw";
import { requirePlatform } from "@/lib/auth";
import { fresh } from "@/lib/request";
import { fmtDate } from "@/lib/dates";
import { planByCode, rupeesText } from "@/lib/plans";
import { PageHeader, Panel, Kpi, KpiGrid, EmptyRow, TableWrap } from "@/components/layout/page";
import { Loading } from "@/components/layout/loading";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata: Metadata = { title: "Payments" };

export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  await fresh();
  await requirePlatform();
  const [orders, total] = await Promise.all([
    rawDb.planOrder.findMany({ where: { status: "PAID" }, orderBy: { paidAt: "desc" }, take: 200, include: { org: { select: { id: true, name: true } } } }),
    rawDb.planOrder.aggregate({ where: { status: "PAID" }, _sum: { amountPaise: true }, _count: true }),
  ]);
  return (
    <>
      <PageHeader title="Payments" description="Every plan payment received through Razorpay. The newest 200 are shown." />
      <KpiGrid className="xl:grid-cols-2">
        <Kpi label="Received in total" value={rupeesText(total._sum.amountPaise ?? 0)} icon={<IndianRupee />} accent="green" />
        <Kpi label="Payments" value={total._count} icon={<Receipt />} accent="blue" />
      </KpiGrid>
      <Panel title="Payments received" contentClassName="px-0 md:px-2 lg:px-4">
        <TableWrap>
          <Table data-payments-table>
            <TableHeader>
              <TableRow>
                <TableHead>Receipt</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead className="hidden md:table-cell">Plan</TableHead>
                <TableHead className="text-right">Amount</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {orders.length === 0 && <EmptyRow cols={5} text="No payments yet." />}
              {orders.map((o) => (
                <TableRow key={o.id}>
                  <TableCell className="tabular-nums">BM-{String(o.id).padStart(5, "0")}</TableCell>
                  <TableCell>{o.paidAt ? fmtDate(o.paidAt) : "-"}</TableCell>
                  <TableCell>
                    <Link href={`/platform/customers/${o.org.id}`} className="text-primary hover:underline">{o.org.name}</Link>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">{planByCode(o.planCode)?.name ?? o.planCode}</TableCell>
                  <TableCell className="text-right font-medium tabular-nums">{rupeesText(o.amountPaise)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableWrap>
      </Panel>
    </>
  );
}
