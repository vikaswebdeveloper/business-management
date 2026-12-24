import { FileText, Clock, CheckCircle2, IndianRupee } from "lucide-react";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { requireUser, isOwner } from "@/lib/auth";
import { requestRange } from "@/lib/request";
import { pagedRows } from "@/lib/paged";
import { getItems, getParties, num, priced } from "@/lib/queries";
import { fmtDate, toISODate } from "@/lib/dates";
import { money } from "@/lib/money";
import { buildHref } from "@/lib/url";
import { ORDER_KINDS, ORDER_STATUSES, isEditable, statusLabel, type OrderKind } from "@/lib/orders";
import { saveOrder } from "@/app/order-actions";
import { PageHeader, Kpi, KpiGrid } from "@/components/layout/page";
import { SectionTabs } from "@/components/layout/section-tabs";
import { DateRangeFilter } from "@/components/layout/date-range-filter";
import { FilterBar } from "@/components/layout/filter-bar";
import { Pagination } from "@/components/layout/pagination";
import { EntryDialog } from "@/components/forms/entry-dialog";
import { OrderFields } from "@/components/forms/order-fields";
import { OrderButtons } from "@/components/forms/order-actions";
import { EditLink, PrintLink } from "@/components/forms/row-actions";
import { RecordCard, RecordList, type Tone } from "@/components/layout/record-card";
import { ItemLines } from "@/components/layout/item-lines";
import { Badge } from "@/components/ui/badge";

type SP = Record<string, string | string[] | undefined>;
const one = (sp: SP, k: string) => (typeof sp[k] === "string" ? (sp[k] as string).trim() : "");
const has = (v: string) => ({ contains: v, mode: "insensitive" as const });

const TONE: Record<string, Tone> = { OPEN: "blue", ACCEPTED: "green", REJECTED: "slate", CONVERTED: "violet", CANCELLED: "rose" };
const BADGE: Record<string, string> = {
  OPEN: "border-blue-500/25 bg-blue-500/12 text-blue-700 dark:text-blue-400",
  ACCEPTED: "border-emerald-500/25 bg-emerald-500/12 text-emerald-700 dark:text-emerald-400",
  REJECTED: "border-slate-500/25 bg-slate-500/12 text-slate-700 dark:text-slate-300",
  CONVERTED: "border-violet-500/25 bg-violet-500/12 text-violet-700 dark:text-violet-400",
  CANCELLED: "border-rose-500/30 bg-rose-500/12 text-rose-700 dark:text-rose-400",
};

/** List of quotations or purchase orders, with the new and edit dialogs. Orders never touch stock, balances or GST. */
export async function OrdersView({ kind, searchParams }: { kind: OrderKind; searchParams: Promise<SP> }) {
  const k = ORDER_KINDS[kind];
  const { sp, range, today } = await requestRange(searchParams);
  const user = await requireUser();
  const owner = isOwner(user);
  const q = one(sp, "q");
  const status = one(sp, "status");
  const party = Number.parseInt(one(sp, "party"), 10);
  const where: Prisma.OrderWhereInput = {
    kind,
    date: { gte: range.from, lte: range.to },
    ...(ORDER_STATUSES.some((s) => s.value === status) ? { status } : {}),
    ...(Number.isFinite(party) ? { partyId: party } : {}),
    ...(q ? { OR: [{ orderNo: has(q) }, { note: has(q) }, { party: { name: has(q) } }, { lines: { some: { item: { name: has(q) } } } }] } : {}),
  };
  const editId = owner && typeof sp.edit === "string" ? Number.parseInt(sp.edit, 10) : NaN;

  const [paged, agg, open, accepted, parties, items, editRow] = await Promise.all([
    pagedRows(sp, () => db.order.count({ where }), (skip, take) =>
      db.order.findMany({
        where,
        orderBy: [{ date: "desc" }, { id: "desc" }],
        skip,
        take,
        include: { party: true, lines: { include: { item: true }, orderBy: { id: "asc" } } },
      })),
    db.order.aggregate({ where: { AND: [where, { status: { in: ["OPEN", "ACCEPTED"] } }] }, _sum: { amount: true } }),
    db.order.count({ where: { AND: [where, { status: "OPEN" }] } }),
    db.order.count({ where: { AND: [where, { status: "ACCEPTED" }] } }),
    getParties(k.partyType, { includeInactive: true }),
    getItems({ includeInactive: true }),
    Number.isFinite(editId) ? db.order.findFirst({ where: { id: editId, kind }, include: { lines: { orderBy: { id: "asc" } } } }) : Promise.resolve(null),
  ]);
  const { rows, info } = paged;
  const priceKind = kind === "QUOTE" ? "sell" : "buy";
  const activeParties = parties.filter((p) => p.active || p.id === editRow?.partyId);
  const activeItems = items.filter((i) => i.active || editRow?.lines.some((l) => l.itemId === i.id));
  const todayIso = toISODate(today);
  const canConvertIt = kind === "QUOTE" || owner;
  const target = kind === "QUOTE" ? "sale" : "purchase";

  return (
    <>
      <SectionTabs section={kind === "QUOTE" ? "sales" : "purchases"} active={k.path} />
      <PageHeader
        title={k.plural}
        description={
          kind === "QUOTE"
            ? "Price offers to your clients. A quotation changes nothing in stock, balances or GST until you turn it into a sale."
            : "Orders to your suppliers. A purchase order changes nothing in stock, balances or GST until you turn it into a purchase."
        }
      >
        <DateRangeFilter from={toISODate(range.from)} to={toISODate(range.to)} today={todayIso} />
        <EntryDialog title={`New ${k.label.toLowerCase()}`} triggerLabel={`New ${k.label.toLowerCase()}`} action={saveOrder} wide shortcut={kind === "QUOTE" ? "quote" : "po"}>
          <OrderFields kind={kind} today={todayIso} parties={parties.filter((p) => p.active)} items={priced(items.filter((i) => i.active), priceKind)} />
        </EntryDialog>
      </PageHeader>
      {editRow && isEditable(editRow.status) && (
        <EntryDialog key={editRow.id} edit id={editRow.id} title={`Edit ${k.label.toLowerCase()} ${editRow.orderNo}`} action={saveOrder} wide>
          <OrderFields kind={kind} today={todayIso} parties={activeParties} items={priced(activeItems, priceKind)} row={editRow} />
        </EntryDialog>
      )}
      <FilterBar
        searchPlaceholder={`Search number, ${kind === "QUOTE" ? "client" : "supplier"}, item…`}
        filters={[
          { key: "status", label: "statuses", options: ORDER_STATUSES.map((s) => ({ value: s.value, label: s.label })) },
          { key: "party", label: kind === "QUOTE" ? "clients" : "suppliers", options: parties.map((p) => ({ value: String(p.id), label: p.name })) },
        ]}
      />
      <KpiGrid>
        <Kpi label={k.plural} value={info.total} icon={<FileText />} accent="violet" />
        <Kpi label="Open" value={open} icon={<Clock />} accent="amber" tone={open > 0 ? "warn" : undefined} />
        <Kpi label="Accepted" value={accepted} icon={<CheckCircle2 />} accent="sky" />
        <Kpi label="Value still open" value={money(num(agg._sum.amount))} icon={<IndianRupee />} accent="blue" />
      </KpiGrid>
      <RecordList count={rows.length} empty={`No ${k.plural.toLowerCase()} match.`}>
        {rows.map((r) => {
          const expired = kind === "QUOTE" && r.validUntil && r.validUntil < today && (r.status === "OPEN" || r.status === "ACCEPTED");
          return (
            <RecordCard
              key={r.id}
              tone={TONE[r.status] ?? "slate"}
              title={r.party.name}
              subtitle={`${r.orderNo} · ${fmtDate(r.date)}`}
              badges={
                <>
                  <Badge className={BADGE[r.status]} data-order-status={r.status}>
                    {statusLabel(r.status)}
                  </Badge>
                  {expired && <Badge className="border-amber-500/30 bg-amber-500/15 text-amber-700 dark:text-amber-400">Expired</Badge>}
                </>
              }
              amount={money(r.amount)}
              details={[
                { label: "Items", value: <ItemLines lines={r.lines} />, full: true },
                { label: "Number", value: r.orderNo },
                { label: "Valid until", value: r.validUntil ? fmtDate(r.validUntil) : null },
                {
                  label: `Became ${target}`,
                  value:
                    r.convertedOutgoingId || r.convertedIncomingId ? (
                      <a className="text-primary hover:underline" href={kind === "QUOTE" ? `/print/outgoing/${r.convertedOutgoingId}` : `/print/incoming/${r.convertedIncomingId}`} target="_blank" rel="noreferrer">
                        Open the {target}
                      </a>
                    ) : null,
                },
                { label: "Terms", value: r.terms, full: true },
                { label: "Note", value: r.note, full: true },
              ]}
              actions={
                <>
                  <PrintLink href={`${k.print}/${r.id}`} label={`Print ${k.label.toLowerCase()}`} />
                  {owner && isEditable(r.status) && <EditLink href={buildHref(k.path, sp, { edit: r.id })} />}
                  <OrderButtons id={r.id} status={r.status} kind={kind} owner={owner} canConvertIt={canConvertIt} />
                </>
              }
            />
          );
        })}
      </RecordList>
      <Pagination info={info} path={k.path} sp={sp} />
    </>
  );
}
