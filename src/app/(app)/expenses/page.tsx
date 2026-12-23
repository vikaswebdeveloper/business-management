import { Suspense } from "react";
import type { Metadata } from "next";
import { CalendarDays, Hash, Receipt, TrendingDown } from "lucide-react";
import { db } from "@/lib/db";
import { requireUser, isOwner } from "@/lib/auth";
import { requestRange } from "@/lib/request";
import { expenseWhere } from "@/lib/filters";
import { pagedRows } from "@/lib/paged";
import { categoryColorMap, getCategoryOrder, getOptions, num } from "@/lib/queries";
import { foldToOther, monthlyBy } from "@/lib/report-math";
import { fmtDate, rangeDays, toISODate } from "@/lib/dates";
import { money } from "@/lib/money";
import { buildHref } from "@/lib/url";
import { saveExpense } from "@/app/actions";
import { PageHeader, Panel, Kpi, KpiGrid } from "@/components/layout/page";
import { DateRangeFilter } from "@/components/layout/date-range-filter";
import { FilterBar } from "@/components/layout/filter-bar";
import { Pagination } from "@/components/layout/pagination";
import { Loading } from "@/components/layout/loading";
import { EntryDialog } from "@/components/forms/entry-dialog";
import { ExpenseFields } from "@/components/forms/entity-fields";
import { DeleteButton, EditLink } from "@/components/forms/row-actions";
import { BarTrend, Donut } from "@/components/charts/charts";
import { RecordCard, RecordList } from "@/components/layout/record-card";
import { Badge } from "@/components/ui/badge";

export const metadata: Metadata = { title: "Expenses" };

export default function Page({ searchParams }: PageProps<"/expenses">) {
  return (
    <Suspense fallback={<Loading />}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

async function Content({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { sp, range, today } = await requestRange(searchParams);
  const user = await requireUser();
  const owner = isOwner(user);
  const where = expenseWhere(sp, range);
  const editId = owner && typeof sp.edit === "string" ? Number.parseInt(sp.edit, 10) : NaN;

  const [paged, agg, todayAgg, chartRows, categories, modes, order, editRow] = await Promise.all([
    pagedRows(sp, () => db.expense.count({ where }), (skip, take) =>
      db.expense.findMany({
        where,
        orderBy: [{ date: "desc" }, { id: "desc" }],
        skip,
        take,
        include: { category: true, mode: true, createdBy: true },
      })),
    db.expense.aggregate({ where, _sum: { amount: true } }),
    db.expense.aggregate({ where: { date: today }, _sum: { amount: true } }),
    db.expense.findMany({ where, select: { date: true, amount: true, category: { select: { name: true } } } }),
    getOptions("EXPENSE_CATEGORY", { includeInactive: true }),
    getOptions("PAYMENT_MODE", { includeInactive: true }),
    getCategoryOrder(),
    Number.isFinite(editId) ? db.expense.findUnique({ where: { id: editId } }) : Promise.resolve(null),
  ]);
  const { rows, info } = paged;
  const total = info.total;

  const colors = categoryColorMap(order);
  const monthly = monthlyBy(
    chartRows.map((r) => ({ date: r.date, amount: num(r.amount), group: r.category.name })),
    range.from,
    range.to,
    6,
  );
  const sliceMap = new Map<string, number>();
  for (const r of chartRows) sliceMap.set(r.category.name, (sliceMap.get(r.category.name) ?? 0) + num(r.amount));
  const folded = foldToOther([...sliceMap.entries()].map(([name, value]) => ({ name, value })), 6);
  const rank = (n: string) => (n === "Other" ? 999 : order.indexOf(n));
  folded.sort((a, b) => rank(a.name) - rank(b.name));
  const slices = folded.map((f) => ({ ...f, color: colors[f.name] }));

  const sum = num(agg._sum.amount);
  const days = rangeDays(range);
  const todayIso = toISODate(today);
  const path = "/expenses";

  return (
    <>
      <PageHeader title="Expenses" description="Daily running costs - fuel, loading, rent, electricity, tea and more.">
        <DateRangeFilter from={toISODate(range.from)} to={toISODate(range.to)} today={todayIso} />
        <EntryDialog title="New expense" triggerLabel="New entry" action={saveExpense} shortcut="expense">
          <ExpenseFields today={todayIso} categories={categories.filter((c) => c.active)} modes={modes.filter((m) => m.active)} />
        </EntryDialog>
      </PageHeader>
      {editRow && (
        <EntryDialog key={editRow.id} edit id={editRow.id} title="Edit expense" action={saveExpense}>
          <ExpenseFields
            today={todayIso}
            categories={categories.filter((c) => c.active || c.id === editRow.categoryId)}
            modes={modes.filter((m) => m.active || m.id === editRow.modeId)}
            row={editRow}
          />
        </EntryDialog>
      )}
      <FilterBar
        excelKind="expenses"
        searchPlaceholder="Search paid to, note, category…"
        filters={[
          { key: "category", label: "categories", options: categories.map((c) => ({ value: String(c.id), label: c.name })) },
          { key: "mode", label: "modes", options: modes.map((c) => ({ value: String(c.id), label: c.name })) },
        ]}
      />
      <KpiGrid>
        <Kpi label="Total expenses" value={money(sum)} icon={<Receipt />} accent="orange" />
        <Kpi label="Today" value={money(num(todayAgg._sum.amount))} icon={<CalendarDays />} accent="amber" />
        <Kpi label="Average per day" value={money(sum / days)} icon={<TrendingDown />} accent="violet" />
        <Kpi label="Entries" value={total} icon={<Hash />} accent="blue" />
      </KpiGrid>
      <div className="mb-5 grid items-start gap-5 lg:grid-cols-3">
        <Panel title="Expenses by month" className="lg:col-span-2">
          <BarTrend data={monthly.data} series={monthly.groups.map((g) => ({ key: g, color: colors[g] }))} stacked />
        </Panel>
        <Panel title="By category">
          <Donut data={slices} />
        </Panel>
      </div>
      <RecordList count={rows.length} empty="No expenses match.">
        {rows.map((r) => (
          <RecordCard
            key={r.id}
            tone="orange"
            title={r.paidTo || r.category.name}
            subtitle={fmtDate(r.date)}
            badges={
              <Badge variant="outline" className="gap-1.5">
                <span className="size-2 rounded-full" style={{ background: colors[r.category.name] }} />
                {r.category.name}
              </Badge>
            }
            amount={money(r.amount)}
            details={[
              { label: "Paid by", value: r.mode?.name },
              { label: "Entered by", value: r.createdBy?.name },
              { label: "Note", value: r.note, full: true },
            ]}
            actions={
              owner ? (
                <>
                  <EditLink href={buildHref(path, sp, { edit: r.id })} />
                  <DeleteButton entity="expense" id={r.id} />
                </>
              ) : undefined
            }
          />
        ))}
      </RecordList>
      <Pagination info={info} path={path} sp={sp} />
    </>
  );
}
