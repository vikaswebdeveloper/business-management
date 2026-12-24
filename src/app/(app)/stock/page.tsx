import { Suspense } from "react";
import type { Metadata } from "next";
import { AlertTriangle, Boxes, IndianRupee, Layers } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { fresh } from "@/lib/request";
import { getStock } from "@/lib/queries";
import { money, money2, qty } from "@/lib/money";
import { PageHeader, Panel, Kpi, KpiGrid, EmptyRow, TableWrap } from "@/components/layout/page";
import { SectionTabs } from "@/components/layout/section-tabs";
import { ExcelLink } from "@/components/layout/export-actions";
import { Loading } from "@/components/layout/loading";
import { BarTrend } from "@/components/charts/charts";
import { WARNING, SERIES } from "@/lib/chart-colors";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata: Metadata = { title: "Stock" };

export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  await fresh();
  await requireUser();
  const all = await getStock();
  // services have no stock
  const rows = all.filter((r) => !r.isService && (r.active || r.balance !== 0 || r.totalIn !== 0));
  const inStock = rows.filter((r) => r.balance > 0).length;
  const low = rows.filter((r) => r.isLow && r.active).length;
  const value = rows.reduce((s, r) => s + r.value, 0);
  const chart = rows
    .filter((r) => r.value > 0)
    .sort((a, b) => b.value - a.value)
    .map((r, i) => ({ name: r.name, value: Math.round(r.value), color: r.isLow ? WARNING : SERIES[i % SERIES.length] }));

  return (
    <>
      <SectionTabs section="stock" active="/stock" />
      <PageHeader
        title="Stock"
        description="Current stock of every product, worked out from purchases, sales, returns and adjustments. Nobody edits stock by hand."
      >
        <ExcelLink kind="stock" />
      </PageHeader>
      <KpiGrid>
        <Kpi label="Items in stock" value={inStock} icon={<Boxes />} accent="blue" />
        <Kpi label="Stock value" value={money(value)} sub="At average purchase rate" icon={<IndianRupee />} accent="violet" />
        <Kpi label="Low-stock items" value={low} icon={<AlertTriangle />} accent="amber" tone={low > 0 ? "warn" : undefined} />
        <Kpi label="Items tracked" value={rows.length} icon={<Layers />} accent="green" />
      </KpiGrid>
      <Panel title="Stock value by item" className="mb-5">
        <BarTrend data={chart} xKey="name" series={[{ key: "value", name: "Stock value" }]} horizontal colorField="color" height={Math.max(180, chart.length * 48 + 40)} />
      </Panel>
      <Panel title="Stock register" contentClassName="px-0 md:px-2 lg:px-4">
        <TableWrap>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Item</TableHead>
                <TableHead className="text-right">Total in</TableHead>
                <TableHead className="text-right">Total out</TableHead>
                <TableHead className="hidden text-right lg:table-cell">Returns / adj.</TableHead>
                <TableHead className="text-right">In stock</TableHead>
                <TableHead className="text-right">Avg. rate</TableHead>
                <TableHead className="text-right">Value</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 && <EmptyRow cols={8} text="No items yet." />}
              {rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="font-medium">{r.name}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {qty(r.totalIn)} {r.unit}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {qty(r.totalOut)} {r.unit}
                  </TableCell>
                  <TableCell className="hidden text-right tabular-nums lg:table-cell">
                    {r.adjust > 0 ? "+" : ""}
                    {qty(r.adjust)} {r.unit}
                  </TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">
                    {qty(r.balance)} {r.unit}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{money2(r.avgRate)}</TableCell>
                  <TableCell className="text-right tabular-nums">{money(r.value)}</TableCell>
                  <TableCell>
                    {r.balance < 0 ? (
                      <Badge className="border-red-500/30 bg-red-500/12 text-red-700 dark:text-red-400">Negative - check entries</Badge>
                    ) : r.isLow ? (
                      <Badge className="border-amber-500/30 bg-amber-500/15 text-amber-700 dark:text-amber-400">Low</Badge>
                    ) : (
                      <Badge className="border-emerald-500/25 bg-emerald-500/12 text-emerald-700 dark:text-emerald-400">OK</Badge>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableWrap>
      </Panel>
    </>
  );
}
