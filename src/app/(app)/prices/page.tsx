import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { Percent, Tag, Tags } from "lucide-react";
import { db } from "@/lib/db";
import { isOwner, requireUser } from "@/lib/auth";
import { fresh } from "@/lib/request";
import { num } from "@/lib/queries";
import { money2, qty } from "@/lib/money";
import { PageHeader, Panel, Kpi, KpiGrid, EmptyRow, TableWrap } from "@/components/layout/page";
import { ExcelLink } from "@/components/layout/export-actions";
import { Loading } from "@/components/layout/loading";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Price list" };

export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  await fresh();
  const user = await requireUser();
  const items = await db.item.findMany({ where: { active: true }, orderBy: { name: "asc" } });
  const rows = items.map((i) => {
    const sell = num(i.defaultRate);
    const buy = num(i.purchaseRate);
    return { id: i.id, name: i.name, unit: i.unit, sell, buy, margin: sell - buy, pct: sell > 0 ? ((sell - buy) / sell) * 100 : 0, low: num(i.lowStockLevel) };
  });
  const priced = rows.filter((r) => r.sell > 0);
  const avgPct = priced.length ? priced.reduce((s, r) => s + r.pct, 0) / priced.length : 0;

  return (
    <>
      <PageHeader
        title="Price list"
        description="The fixed prices used on every entry. Entries fill these in and lock them, so nobody types a wrong rate."
      >
        <ExcelLink kind="prices" />
        {isOwner(user) && (
          <Link href="/settings?tab=items" className={cn(buttonVariants())}>
            Edit prices
          </Link>
        )}
      </PageHeader>
      <KpiGrid>
        <Kpi label="Products" value={rows.length} icon={<Tags />} accent="blue" />
        <Kpi label="With a selling price" value={priced.length} icon={<Tag />} accent="violet" />
        <Kpi label="Average margin" value={`${avgPct.toFixed(0)}%`} sub="Selling price over purchase price" icon={<Percent />} accent="green" />
        <Kpi label="Units used" value={new Set(rows.map((r) => r.unit)).size} icon={<Tags />} accent="amber" />
      </KpiGrid>
      <Panel contentClassName="px-0 md:px-2 lg:px-4">
        <TableWrap>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Product</TableHead>
                <TableHead>Unit</TableHead>
                <TableHead className="text-right">Selling price</TableHead>
                <TableHead className="text-right">Purchase price</TableHead>
                <TableHead className="hidden text-right md:table-cell">Margin</TableHead>
                <TableHead className="hidden text-right lg:table-cell">Low-stock alert</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 && <EmptyRow cols={6} text="No products yet. Add them in Settings, Items." />}
              {rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="font-medium">{r.name}</TableCell>
                  <TableCell>{r.unit}</TableCell>
                  <TableCell className="text-right font-medium tabular-nums">{money2(r.sell)}</TableCell>
                  <TableCell className="text-right tabular-nums">{money2(r.buy)}</TableCell>
                  <TableCell className="hidden text-right tabular-nums md:table-cell">
                    {money2(r.margin)} <span className="text-xs text-muted-foreground">({r.pct.toFixed(0)}%)</span>
                  </TableCell>
                  <TableCell className="hidden text-right tabular-nums lg:table-cell">{r.low > 0 ? `${qty(r.low)} ${r.unit}` : "-"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableWrap>
      </Panel>
    </>
  );
}
