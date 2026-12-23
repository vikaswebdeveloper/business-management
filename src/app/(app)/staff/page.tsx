import { Suspense } from "react";
import type { Metadata } from "next";
import { HandCoins, Users, Wallet, CalendarClock } from "lucide-react";
import { db } from "@/lib/db";
import { requireOwner } from "@/lib/auth";
import { requestRange } from "@/lib/request";
import { staffPaymentWhere } from "@/lib/filters";
import { pagedRows } from "@/lib/paged";
import { getOptions, num } from "@/lib/queries";
import { fmtDate, toISODate } from "@/lib/dates";
import { money } from "@/lib/money";
import { buildHref } from "@/lib/url";
import { saveStaff, saveStaffPayment } from "@/app/actions";
import { STAFF_KINDS } from "@/lib/constants";
import { PageHeader, Panel, Kpi, KpiGrid, EmptyRow, TableWrap } from "@/components/layout/page";
import { DateRangeFilter } from "@/components/layout/date-range-filter";
import { FilterBar } from "@/components/layout/filter-bar";
import { Pagination } from "@/components/layout/pagination";
import { Loading } from "@/components/layout/loading";
import { EntryDialog } from "@/components/forms/entry-dialog";
import { StaffFields, StaffPaymentFields } from "@/components/forms/entity-fields";
import { DeleteButton, EditLink, ToggleActiveButton } from "@/components/forms/row-actions";
import { BarTrend } from "@/components/charts/charts";
import { seriesColor } from "@/lib/chart-colors";
import { RecordCard, RecordList } from "@/components/layout/record-card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Staff" };

export default function Page({ searchParams }: PageProps<"/staff">) {
  return (
    <Suspense fallback={<Loading />}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

const kindLabel = Object.fromEntries(STAFF_KINDS.map((k) => [k.value, k.label]));

async function Content({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { sp, range, today } = await requestRange(searchParams);
  await requireOwner();
  const where = staffPaymentWhere(sp, range);
  const editPay = typeof sp.edit === "string" ? Number.parseInt(sp.edit, 10) : NaN;
  const editStaff = typeof sp.editStaff === "string" ? Number.parseInt(sp.editStaff, 10) : NaN;

  const [paged, all, staff, paidBy, modes, editPayRow, editStaffRow] = await Promise.all([
    pagedRows(sp, () => db.staffPayment.count({ where }), (skip, take) =>
      db.staffPayment.findMany({
        where,
        orderBy: [{ date: "desc" }, { id: "desc" }],
        skip,
        take,
        include: { staff: true, mode: true },
      })),
    db.staffPayment.findMany({ where, select: { staffId: true, kind: true, amount: true, staff: { select: { name: true } } } }),
    db.staff.findMany({ orderBy: { name: "asc" } }),
    db.staffPayment.groupBy({ by: ["staffId"], where: { date: { gte: range.from, lte: range.to } }, _sum: { amount: true } }),
    getOptions("PAYMENT_MODE", { includeInactive: true }),
    Number.isFinite(editPay) ? db.staffPayment.findUnique({ where: { id: editPay } }) : Promise.resolve(null),
    Number.isFinite(editStaff) ? db.staff.findUnique({ where: { id: editStaff } }) : Promise.resolve(null),
  ]);
  const { rows, info } = paged;

  const active = staff.filter((s) => s.active);
  const monthly = active.reduce((s, x) => s + (x.wageType === "DAILY" ? num(x.wageAmount) * 26 : num(x.wageAmount)), 0);
  const paidTotal = all.reduce((s, r) => s + num(r.amount), 0);
  const advances = all.filter((r) => r.kind === "ADVANCE").reduce((s, r) => s + num(r.amount), 0);
  const paidMap = new Map(paidBy.map((p) => [p.staffId, num(p._sum.amount)]));

  const perStaff = new Map<string, Record<string, number>>();
  for (const r of all) {
    const row = perStaff.get(r.staff.name) ?? {};
    row[r.kind] = (row[r.kind] ?? 0) + num(r.amount);
    perStaff.set(r.staff.name, row);
  }
  const chartData = [...perStaff.entries()].map(([name, kinds]) => ({ name, ...kinds }));
  const kindsPresent = STAFF_KINDS.filter((k) => all.some((r) => r.kind === k.value));

  const todayIso = toISODate(today);
  const path = "/staff";
  const activeModes = modes.filter((m) => m.active);

  return (
    <>
      <PageHeader title="Staff" description="Staff members, salaries, daily wages, advances and bonuses.">
        <DateRangeFilter from={toISODate(range.from)} to={toISODate(range.to)} today={todayIso} />
        <EntryDialog title="New staff member" triggerLabel="Staff" triggerVariant="outline" action={saveStaff}>
          <StaffFields today={todayIso} />
        </EntryDialog>
        <EntryDialog title="Staff payment" triggerLabel="Payment" action={saveStaffPayment}>
          <StaffPaymentFields today={todayIso} staff={active} modes={activeModes} />
        </EntryDialog>
      </PageHeader>
      {editPayRow && (
        <EntryDialog key={`p${editPayRow.id}`} edit id={editPayRow.id} title="Edit staff payment" action={saveStaffPayment}>
          <StaffPaymentFields
            today={todayIso}
            staff={staff.filter((s) => s.active || s.id === editPayRow.staffId)}
            modes={modes.filter((m) => m.active || m.id === editPayRow.modeId)}
            row={editPayRow}
          />
        </EntryDialog>
      )}
      {editStaffRow && (
        <EntryDialog key={`s${editStaffRow.id}`} edit editParam="editStaff" id={editStaffRow.id} title="Edit staff member" action={saveStaff}>
          <StaffFields today={todayIso} row={editStaffRow} />
        </EntryDialog>
      )}
      <FilterBar
        excelKind="staff-payments"
        searchPlaceholder="Search staff, note…"
        filters={[
          { key: "staff", label: "staff", options: staff.map((s) => ({ value: String(s.id), label: s.name })) },
          { key: "kind", label: "types", options: STAFF_KINDS },
        ]}
      />
      <KpiGrid>
        <Kpi label="Active staff" value={active.length} icon={<Users />} accent="orange" />
        <Kpi label="Monthly wage bill" value={money(monthly)} sub="Daily wage × 26 days" icon={<CalendarClock />} accent="violet" />
        <Kpi label="Paid in period" value={money(paidTotal)} icon={<Wallet />} accent="blue" />
        <Kpi label="Advances in period" value={money(advances)} icon={<HandCoins />} accent="amber" />
      </KpiGrid>
      <Panel title="Payments per staff member" className="mb-5">
        <BarTrend data={chartData} xKey="name" series={kindsPresent.map((k, i) => ({ key: k.value, name: k.label, color: seriesColor(i) }))} stacked height={240} />
      </Panel>
      <div className="grid gap-6">
        <Panel title="Staff" contentClassName="px-0 md:px-2 lg:px-4">
          <TableWrap>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead className="text-right">Wage</TableHead>
                  <TableHead className="text-right">Paid (period)</TableHead>
                  <TableHead className="w-28" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {staff.length === 0 && <EmptyRow cols={5} text="No staff yet." />}
                {staff.map((s) => (
                  <TableRow key={s.id} className={cn(!s.active && "opacity-60")}>
                    <TableCell>
                      <div className="font-medium">{s.name}</div>
                      <div className="text-xs text-muted-foreground">{s.phone}</div>
                    </TableCell>
                    <TableCell>{s.role}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {money(s.wageAmount)}
                      <span className="text-xs text-muted-foreground">/{s.wageType === "DAILY" ? "day" : "month"}</span>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{money(paidMap.get(s.id) ?? 0)}</TableCell>
                    <TableCell>
                      <div className="flex items-center justify-end">
                        <EditLink href={buildHref(path, sp, { editStaff: s.id }, ["edit"])} label="Edit staff member" />
                        <ToggleActiveButton entity="staff" id={s.id} active={s.active} />
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableWrap>
        </Panel>
        <div className="min-w-0">
          <h2 className="mb-2.5 text-base font-medium">Payments</h2>
          <RecordList count={rows.length} empty="No staff payments match.">
            {rows.map((r) => (
              <RecordCard
                key={r.id}
                tone={r.kind === "ADVANCE" ? "amber" : "violet"}
                title={r.staff.name}
                subtitle={fmtDate(r.date)}
                badges={<Badge variant={r.kind === "ADVANCE" ? "secondary" : "outline"}>{kindLabel[r.kind] ?? r.kind}</Badge>}
                amount={money(r.amount)}
                details={[
                  { label: "Paid by", value: r.mode?.name },
                  { label: "Note", value: r.note, full: true },
                ]}
                actions={
                  <>
                    <EditLink href={buildHref(path, sp, { edit: r.id }, ["editStaff"])} />
                    <DeleteButton entity="staffPayment" id={r.id} />
                  </>
                }
              />
            ))}
          </RecordList>
          <Pagination info={info} path={path} sp={sp} />
        </div>
      </div>
    </>
  );
}
