import { Suspense } from "react";
import type { Metadata } from "next";
import { Boxes, IndianRupee, Truck, PackageCheck } from "lucide-react";
import { db } from "@/lib/db";
import { requireUser, isOwner } from "@/lib/auth";
import { requestRange } from "@/lib/request";
import { incomingWhere } from "@/lib/filters";
import { pagedRows } from "@/lib/paged";
import { getItems, getOptions, getParties, num, priced } from "@/lib/queries";
import { monthlyBy } from "@/lib/report-math";
import { fmtDate, toISODate } from "@/lib/dates";
import { money } from "@/lib/money";
import { buildHref } from "@/lib/url";
import { saveIncoming } from "@/app/actions";
import { PageHeader, Panel, Kpi, KpiGrid } from "@/components/layout/page";
import { DateRangeFilter } from "@/components/layout/date-range-filter";
import { FilterBar } from "@/components/layout/filter-bar";
import { locationFilter } from "@/lib/location";
import { Pagination } from "@/components/layout/pagination";
import { Loading } from "@/components/layout/loading";
import { EntryDialog } from "@/components/forms/entry-dialog";
import { SectionTabs } from "@/components/layout/section-tabs";
import { IncomingFields } from "@/components/forms/entity-fields";
import { DeleteButton, EditLink, PrintLink } from "@/components/forms/row-actions";
import { BarTrend } from "@/components/charts/charts";
import { seriesColor } from "@/lib/chart-colors";
import { RecordCard, RecordList } from "@/components/layout/record-card";
import { ItemLines } from "@/components/layout/item-lines";

export const metadata: Metadata = { title: "Purchases" };

export default function Page({ searchParams }: PageProps<"/incoming">) {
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
  const where = incomingWhere(sp, range);
  const locP = locationFilter("SUPPLIER"); // runs alongside the queries below
  const editId = owner && typeof sp.edit === "string" ? Number.parseInt(sp.edit, 10) : NaN;

  const [paged, agg, chartRows, suppliers, items, types, places, editRow] = await Promise.all([
    pagedRows(sp, () => db.incoming.count({ where }), (skip, take) =>
      db.incoming.findMany({
        where,
        orderBy: [{ date: "desc" }, { id: "desc" }],
        skip,
        take,
        include: { party: true, type: true, createdBy: true, lines: { include: { item: true } } },
      })),
    db.incoming.aggregate({ where, _sum: { amount: true, freight: true } }),
    db.incoming.findMany({ where, select: { date: true, amount: true, party: { select: { state: true } } } }),
    getParties("SUPPLIER", { includeInactive: true }),
    getItems({ includeInactive: true }),
    getOptions("INCOMING_TYPE", { includeInactive: true }),
    getOptions("PLACE"),
    Number.isFinite(editId) ? db.incoming.findUnique({ where: { id: editId }, include: { lines: true } }) : Promise.resolve(null),
  ]);
  const { rows, info } = paged;
  const locF = await locP;
  const total = info.total;

  const chart = monthlyBy(
    chartRows.map((r) => ({ date: r.date, amount: num(r.amount), group: r.party.state ?? "Unknown" })),
    range.from,
    range.to,
    4,
  );

  const goods = num(agg._sum.amount);
  const freight = num(agg._sum.freight);
  const activeSuppliers = suppliers.filter((c) => c.active || (editRow && c.id === editRow.partyId));
  const activeItems = items.filter((i) => i.active || editRow?.lines.some((l) => l.itemId === i.id));
  const activeTypes = types.filter((t) => t.active || t.id === editRow?.typeId);
  const todayIso = toISODate(today);
  const path = "/incoming";

  return (
    <>
      <SectionTabs section="purchases" active="/incoming" />
      <PageHeader title="Purchases" description="Goods received from suppliers in other states. Every entry adds to stock and to the supplier's khata.">
        <DateRangeFilter from={toISODate(range.from)} to={toISODate(range.to)} today={todayIso} />
        <EntryDialog title="New purchase entry" triggerLabel="New entry" action={saveIncoming} wide shortcut="purchase">
          <IncomingFields trips={user.business.trips} places={places} today={todayIso} parties={suppliers.filter((c) => c.active)} types={types.filter((t) => t.active)} items={priced(items.filter((i) => i.active), "buy")} />
        </EntryDialog>
      </PageHeader>
      {editRow && (
        <EntryDialog key={editRow.id} edit id={editRow.id} title="Edit purchase entry" action={saveIncoming} wide>
          <IncomingFields trips={user.business.trips} places={places} today={todayIso} parties={activeSuppliers} types={activeTypes} items={priced(activeItems, "buy")} row={editRow} />
        </EntryDialog>
      )}
      <FilterBar
        excelKind="incoming"
        searchPlaceholder="Search bill, supplier, item, vehicle…"
        filters={[
          { key: "party", label: "suppliers", options: suppliers.map((c) => ({ value: String(c.id), label: c.name })) },
          { key: "item", label: "items", options: items.map((i) => ({ value: String(i.id), label: i.name })) },
          { key: "type", label: "types", options: types.map((t) => ({ value: String(t.id), label: t.name })) },
          locF,
        ]}
      />
      <KpiGrid>
        <Kpi label="Entries" value={total} icon={<PackageCheck />} accent="blue" />
        <Kpi label="Goods value" value={money(goods)} icon={<Boxes />} accent="amber" />
        <Kpi label="Freight" value={money(freight)} icon={<Truck />} accent="orange" />
        <Kpi label="Total cost" value={money(goods + freight)} icon={<IndianRupee />} accent="violet" />
      </KpiGrid>
      <Panel title="Purchases by month" description="Goods value by supplier state" className="mb-5">
        <BarTrend data={chart.data} series={chart.groups.map((g, i) => ({ key: g, color: seriesColor(i) }))} stacked />
      </Panel>
      <RecordList count={rows.length} empty="No purchase entries match.">
        {rows.map((r) => (
          <RecordCard
            key={r.id}
            tone="amber"
            title={r.party.name}
            subtitle={`${fmtDate(r.date)}${r.party.state ? ` · ${r.party.state}` : ""}`}
            meta={
              r.truckNo || r.driverName || r.fromPlace || r.toPlace ? (
                <>
                  {[r.truckNo, r.driverName].filter(Boolean).join(" · ")}
                  {r.fromPlace || r.toPlace ? `${r.truckNo || r.driverName ? " · " : ""}${r.fromPlace ?? "?"} → ${r.toPlace ?? "?"}` : ""}
                </>
              ) : undefined
            }
            amount={money(num(r.amount) + num(r.freight))}
            details={[
              { label: "Items", value: <ItemLines lines={r.lines} />, full: true },
              { label: "Goods value", value: money(r.amount) },
              { label: "Freight", value: num(r.freight) > 0 ? money(r.freight) : null },
              { label: "Bill no.", value: r.billNo },
              { label: "Type", value: r.type?.name },
              { label: "Entered by", value: r.createdBy?.name },
              { label: "Note", value: r.note, full: true },
            ]}
            actions={
              <>
                <PrintLink href={`/print/incoming/${r.id}`} label="Print purchase entry" />
                {owner && (
                  <>
                    <EditLink href={buildHref(path, sp, { edit: r.id })} />
                    <DeleteButton entity="incoming" id={r.id} />
                  </>
                )}
              </>
            }
          />
        ))}
      </RecordList>
      <Pagination info={info} path={path} sp={sp} />
    </>
  );
}
