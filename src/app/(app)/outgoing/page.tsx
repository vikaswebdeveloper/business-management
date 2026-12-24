import { Suspense } from "react";
import type { Metadata } from "next";
import { ShoppingBag, Users, Clock, IndianRupee } from "lucide-react";
import { db } from "@/lib/db";
import { SHARE_LINKS_KEY, saleShareText, shareLinksOn } from "@/lib/share-link-server";
import { ShareInvoiceIcon } from "@/components/share/share-invoice";
import { requireUser, isOwner } from "@/lib/auth";
import { GstDocButtons } from "@/app/(app)/gst/_parts/doc-buttons";
import { isServiceCode, needsEwayBill } from "@/lib/gst-math";
import { getBusiness } from "@/lib/queries";
import { requestRange } from "@/lib/request";
import { outgoingWhere } from "@/lib/filters";
import { pagedRows } from "@/lib/paged";
import { getStock, getItems, getOptions, getParties, num, priced } from "@/lib/queries";
import { monthlyBy } from "@/lib/report-math";
import { toISODate } from "@/lib/dates";
import { fmtDate } from "@/lib/dates";
import { money } from "@/lib/money";
import { buildHref } from "@/lib/url";
import { saveOutgoing } from "@/app/actions";
import { PageHeader, Panel, Kpi, KpiGrid } from "@/components/layout/page";
import { SectionTabs } from "@/components/layout/section-tabs";
import { DateRangeFilter } from "@/components/layout/date-range-filter";
import { FilterBar } from "@/components/layout/filter-bar";
import { locationFilter } from "@/lib/location";
import { Pagination } from "@/components/layout/pagination";
import { Loading } from "@/components/layout/loading";
import { EntryDialog } from "@/components/forms/entry-dialog";
import { OutgoingFields } from "@/components/forms/entity-fields";
import { DeleteButton, EditLink, PrintLink } from "@/components/forms/row-actions";
import { CancelInvoiceButton } from "@/components/forms/cancel-invoice";
import { BarTrend } from "@/components/charts/charts";
import { seriesColor } from "@/lib/chart-colors";
import { RecordCard, RecordList } from "@/components/layout/record-card";
import { ItemLines } from "@/components/layout/item-lines";
import { Badge } from "@/components/ui/badge";

export const metadata: Metadata = { title: "Sales" };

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
  // e-invoice and e-way bill files only make sense for a business registered for GST
  const businessP = getBusiness(); // runs alongside the queries below (the name goes into shared invoices)
  const linkP = db.setting.findFirst({ where: { key: SHARE_LINKS_KEY } });
  // the Cancelled tab lists only cancelled invoices; everywhere else they are hidden (see src/lib/tenant.ts)
  const showCancelled = sp.cancelled === "1";
  const where = showCancelled ? { AND: [outgoingWhere(sp, range), { cancelled: true }] } : outgoingWhere(sp, range);
  const editId = owner && typeof sp.edit === "string" ? Number.parseInt(sp.edit, 10) : NaN;
  const locP = locationFilter("CLIENT"); // runs alongside the queries below

  const [paged, agg, served, pending, lines, clients, items, types, places, editRow, stockRows] = await Promise.all([
    pagedRows(sp, () => db.outgoing.count({ where }), (skip, take) =>
      db.outgoing.findMany({
        where,
        orderBy: [{ date: "desc" }, { id: "desc" }],
        skip,
        take,
        include: { party: true, type: true, createdBy: true, lines: { include: { item: true } } },
      })),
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
    getStock(),
  ]);
  const business = await businessP;
  const gstRegistered = owner && business.gstScheme === "REGULAR";
  const share = { id: user.business.id, name: business.businessName, linksOn: shareLinksOn((await linkP)?.value) };
  const { rows, info } = paged;
  const locF = await locP;
  const total = info.total;

  const chart = monthlyBy(
    lines.map((l) => ({ date: l.outgoing.date, amount: num(l.amount), group: l.item.name })),
    range.from,
    range.to,
    6,
  );

  const activeClients = clients.filter((c) => c.active || (editRow && c.id === editRow.partyId));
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
      <SectionTabs section="sales" active={showCancelled ? "/outgoing?cancelled=1" : sp.status === "PENDING" ? "/outgoing?status=PENDING" : "/outgoing"} />
      <PageHeader title="Sales" description="Sales and orders to your clients. Every sale reduces stock and adds to the client's khata. Keep an order as Pending until it is delivered.">
        <DateRangeFilter from={toISODate(range.from)} to={toISODate(range.to)} today={todayIso} />
        <EntryDialog title="New sale" triggerLabel="New entry" action={saveOutgoing} wide shortcut="sale">
          <OutgoingFields trips={user.business.trips} places={places} today={todayIso} parties={clients.filter((c) => c.active)} types={types.filter((t) => t.active)} items={withStock(priced(items.filter((i) => i.active), "sell"))} />
        </EntryDialog>
      </PageHeader>
      {editRow && (
        <EntryDialog key={editRow.id} edit id={editRow.id} title="Edit sale" action={saveOutgoing} wide>
          <OutgoingFields trips={user.business.trips} places={places} today={todayIso} parties={activeClients} types={activeTypes} items={withStock(priced(activeItems, "sell"))} row={editRow} />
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
          locF,
        ]}
      />
      <KpiGrid>
        <Kpi label="Sales" value={total} icon={<ShoppingBag />} accent="violet" />
        <Kpi label="Sales value" value={money(num(agg._sum.amount))} icon={<IndianRupee />} accent="blue" />
        <Kpi label="Clients served" value={served.length} icon={<Users />} accent="sky" />
        <Kpi label="Pending orders" value={pending} icon={<Clock />} accent="amber" tone={pending > 0 ? "warn" : undefined} />
      </KpiGrid>
      <Panel title="Sales by month" className="mb-5">
        <BarTrend data={chart.data} series={chart.groups.map((g, i) => ({ key: g, color: seriesColor(i) }))} stacked />
      </Panel>
      <RecordList count={rows.length} empty="No sales match.">
        {rows.map((r) => (
          <RecordCard
            key={r.id}
            tone={r.cancelled ? "rose" : r.status === "PENDING" ? "amber" : "blue"}
            title={r.party.name}
            subtitle={`${fmtDate(r.date)}${r.party.city ? ` · ${r.party.city}` : ""}`}
            badges={
              r.cancelled ? (
                <Badge className="border-rose-500/30 bg-rose-500/12 text-rose-700 dark:text-rose-400" data-cancelled>
                  Cancelled
                </Badge>
              ) : (
                <>
                  {r.status === "PENDING" ? (
                    <Badge className="border-amber-500/30 bg-amber-500/15 text-amber-700 dark:text-amber-400">Pending</Badge>
                  ) : (
                    <Badge className="border-emerald-500/25 bg-emerald-500/12 text-emerald-700 dark:text-emerald-400">Delivered</Badge>
                  )}
                  {gstRegistered &&
                    needsEwayBill({
                      total: num(r.amount),
                      ewayBillNo: r.ewayBillNo,
                      lines: r.lines.map((l) => ({ isService: l.item.isService || isServiceCode(l.hsn ?? l.item.hsn ?? "") })),
                    }) && (
                      <Badge className="border-amber-500/30 bg-amber-500/15 text-amber-700 dark:text-amber-400" data-eway-needed title="Goods over ₹50,000 need an e-way bill">
                        E-way bill needed
                      </Badge>
                    )}
                </>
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
              { label: "Invoice no.", value: r.invoiceNo },
              ...(r.cancelled ? [{ label: "Cancelled", value: `${r.cancelledAt ? fmtDate(r.cancelledAt) : ""} · ${r.cancelReason ?? ""}`, full: true }] : []),
              { label: "Challan no.", value: r.challanNo },
              { label: "Type", value: r.type?.name },
              { label: "Entered by", value: r.createdBy?.name },
              { label: "Note", value: r.note, full: true },
            ]}
            actions={
              <>
                <PrintLink href={`/print/outgoing/${r.id}`} label="Print invoice" />
                {!r.cancelled && <ShareInvoiceIcon phone={r.party.phone} text={saleShareText(r, share)} />}
                {owner && gstRegistered && !r.cancelled && <GstDocButtons id={r.id} />}
                {owner && !r.cancelled && (
                  <>
                    <EditLink href={buildHref(path, sp, { edit: r.id })} />
                    {/* cancelling keeps the GST invoice number on record, so the series has no gap */}
                    {r.invoiceNo && <CancelInvoiceButton id={r.id} invoiceNo={r.invoiceNo} hasIrn={!!r.irn} />}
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
