import { Suspense } from "react";
import type { Metadata } from "next";
import { Truck, Users, Clock, IndianRupee } from "lucide-react";
import { db } from "@/lib/db";
import { requireUser, isOwner } from "@/lib/auth";
import { requestRange } from "@/lib/request";
import { outgoingWhere } from "@/lib/filters";
import { pageInfo } from "@/lib/paginate";
import { getStock, getItems, getOptions, getParties, num, priced } from "@/lib/queries";
import { monthlyBy } from "@/lib/report-math";
import { toISODate } from "@/lib/dates";
import { fmtDate } from "@/lib/dates";
import { money } from "@/lib/money";
import { buildHref } from "@/lib/url";
import { saveOutgoing } from "@/app/actions";
import { PageHeader, Panel, Kpi, KpiGrid } from "@/components/layout/page";
import { DateRangeFilter } from "@/components/layout/date-range-filter";
import { FilterBar } from "@/components/layout/filter-bar";
import { Pagination } from "@/components/layout/pagination";
import { Loading } from "@/components/layout/loading";
import { EntryDialog } from "@/components/forms/entry-dialog";
import { OutgoingFields } from "@/components/forms/entity-fields";
import { DeleteButton, EditLink, PrintLink } from "@/components/forms/row-actions";
import { BarTrend } from "@/components/charts/charts";
import { seriesColor } from "@/lib/chart-colors";
import { RecordCard, RecordList } from "@/components/layout/record-card";
import { ItemLines } from "@/components/layout/item-lines";
import { Badge } from "@/components/ui/badge";

export const metadata: Metadata = { title: "Product Outgoing" };

export default function Page({ searchParams }: PageProps<"/outgoing">) {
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
  const where = outgoingWhere(sp, range);
  const total = await db.outgoing.count({ where });
  const info = pageInfo(total, sp);
  const editId = owner && typeof sp.edit === "string" ? Number.parseInt(sp.edit, 10) : NaN;

  const [rows, agg, served, pending, lines, clients, items, types, places, editRow] = await Promise.all([
    db.outgoing.findMany({
      where,
      orderBy: [{ date: "desc" }, { id: "desc" }],
      skip: info.skip,
      take: info.take,
      include: { party: true, type: true, createdBy: true, lines: { include: { item: true } } },
    }),
    db.outgoing.aggregate({ where, _sum: { amount: true } }),
    db.outgoing.groupBy({ by: ["partyId"], where }),
    db.outgoing.count({ where: { AND: [where, { status: "PENDING" }] } }),
    db.outgoingLine.findMany({ where: { outgoing: where }, select: { amount: true, item: { select: { name: true } }, outgoing: { select: { date: true } } } }),
    getParties("CLIENT", { includeInactive: true }),
    getItems({ includeInactive: true }),
    getOptions("OUTGOING_TYPE", { includeInactive: true }),
    getOptions("PLACE"),
    Number.isFinite(editId)
      ? db.outgoing.findUnique({ where: { id: editId }, include: { lines: true } })
      : Promise.resolve(null),
  ]);

  const chart = monthlyBy(
    lines.map((l) => ({ date: l.outgoing.date, amount: num(l.amount), group: l.item.name })),
    range.from,
    range.to,
    6,
  );

  const activeClients = clients.filter((c) => c.active || (editRow && c.id === editRow.partyId));
  const stockRows = await getStock();
  const onHand = (id: number) => {
    const base = stockRows.find((x) => x.id === id)?.balance ?? 0;
    // when editing, the quantity already on this delivery is available again
    return base + (editRow?.lines.filter((l) => l.itemId === id).reduce((t, l) => t + num(l.quantity), 0) ?? 0);
  };
  const withStock = <T extends { id: number }>(list: T[]) => list.map((i) => ({ ...i, stock: onHand(i.id) }));
  const activeItems = items.filter((i) => i.active || editRow?.lines.some((l) => l.itemId === i.id));
  const activeTypes = types.filter((t) => t.active || t.id === editRow?.typeId);
  const todayIso = toISODate(today);
  const path = "/outgoing";

  return (
    <>
      <PageHeader title="Product Outgoing" description="Deliveries and challans to clients in Surat. Every delivery reduces stock and adds to the client's khata.">
        <DateRangeFilter from={toISODate(range.from)} to={toISODate(range.to)} today={todayIso} />
        <EntryDialog title="New delivery" triggerLabel="New entry" action={saveOutgoing} wide>
          <OutgoingFields places={places} today={todayIso} parties={clients.filter((c) => c.active)} types={types.filter((t) => t.active)} items={withStock(priced(items.filter((i) => i.active), "sell"))} />
        </EntryDialog>
      </PageHeader>
      {editRow && (
        <EntryDialog key={editRow.id} edit id={editRow.id} title="Edit delivery" action={saveOutgoing} wide>
          <OutgoingFields places={places} today={todayIso} parties={activeClients} types={activeTypes} items={withStock(priced(activeItems, "sell"))} row={editRow} />
        </EntryDialog>
      )}
      <FilterBar
        excelKind="outgoing"
        searchPlaceholder="Search challan, client, item…"
        filters={[
          { key: "party", label: "clients", options: clients.map((c) => ({ value: String(c.id), label: c.name })) },
          { key: "item", label: "items", options: items.map((i) => ({ value: String(i.id), label: i.name })) },
          {
            key: "status",
            label: "statuses",
            options: [
              { value: "DELIVERED", label: "Delivered" },
              { value: "PENDING", label: "Pending" },
            ],
          },
          { key: "type", label: "types", options: types.map((t) => ({ value: String(t.id), label: t.name })) },
        ]}
      />
      <KpiGrid>
        <Kpi label="Deliveries" value={total} icon={<Truck />} accent="violet" />
        <Kpi label="Sales value" value={money(num(agg._sum.amount))} icon={<IndianRupee />} accent="blue" />
        <Kpi label="Clients served" value={served.length} icon={<Users />} accent="sky" />
        <Kpi label="Pending deliveries" value={pending} icon={<Clock />} accent="amber" tone={pending > 0 ? "warn" : undefined} />
      </KpiGrid>
      <Panel title="Outgoing by month" className="mb-5">
        <BarTrend data={chart.data} series={chart.groups.map((g, i) => ({ key: g, color: seriesColor(i) }))} stacked />
      </Panel>
      <RecordList count={rows.length} empty="No deliveries match.">
        {rows.map((r) => (
          <RecordCard
            key={r.id}
            tone={r.status === "PENDING" ? "amber" : "blue"}
            title={r.party.name}
            subtitle={`${fmtDate(r.date)}${r.party.city ? ` · ${r.party.city}` : ""}`}
            badges={
              r.status === "PENDING" ? (
                <Badge className="border-amber-500/30 bg-amber-500/15 text-amber-700 dark:text-amber-400">Pending</Badge>
              ) : (
                <Badge className="border-emerald-500/25 bg-emerald-500/12 text-emerald-700 dark:text-emerald-400">Delivered</Badge>
              )
            }
            meta={
              r.truckNo || r.driverName || r.fromPlace || r.toPlace ? (
                <>
                  {[r.truckNo, r.driverName].filter(Boolean).join(" · ")}
                  {r.fromPlace || r.toPlace ? `${r.truckNo || r.driverName ? " · " : ""}${r.fromPlace ?? "?"} → ${r.toPlace ?? "?"}` : ""}
                </>
              ) : undefined
            }
            amount={money(r.amount)}
            details={[
              { label: "Items", value: <ItemLines lines={r.lines} />, full: true },
              { label: "Challan no.", value: r.challanNo },
              { label: "Type", value: r.type?.name },
              { label: "Entered by", value: r.createdBy?.name },
              { label: "Note", value: r.note, full: true },
            ]}
            actions={
              <>
                <PrintLink href={`/print/outgoing/${r.id}`} label="Print challan" />
                {owner && (
                  <>
                    <EditLink href={buildHref(path, sp, { edit: r.id })} />
                    <DeleteButton entity="outgoing" id={r.id} />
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
