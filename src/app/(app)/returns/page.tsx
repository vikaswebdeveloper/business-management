import { Suspense } from "react";
import type { Metadata } from "next";
import { ArrowDownLeft, ArrowUpRight, FileText, Scale, Flame, PackageMinus, PackagePlus, ClipboardCheck } from "lucide-react";
import { db } from "@/lib/db";
import { requireUser, isOwner } from "@/lib/auth";
import { requestRange } from "@/lib/request";
import { adjustmentWhere, returnWhere } from "@/lib/filters";
import { pagedRows } from "@/lib/paged";
import { getItems, getParties, num, priced } from "@/lib/queries";
import { fmtDate, toISODate } from "@/lib/dates";
import { money, qty } from "@/lib/money";
import { buildHref } from "@/lib/url";
import { saveAdjustment, saveReturn } from "@/app/actions";
import { ADJUST_REASON_LABEL } from "@/lib/constants";
import { PageHeader, Kpi, KpiGrid } from "@/components/layout/page";
import { DateRangeFilter } from "@/components/layout/date-range-filter";
import { FilterBar } from "@/components/layout/filter-bar";
import { locationFilter } from "@/lib/location";
import { Pagination } from "@/components/layout/pagination";
import { Loading } from "@/components/layout/loading";
import { UnderlineTabs } from "@/components/layout/segmented";
import { EntryDialog } from "@/components/forms/entry-dialog";
import { AdjustmentFields, ReturnFields } from "@/components/forms/entity-fields";
import type { AgainstDoc } from "@/components/forms/against-invoice";
import { DeleteButton, EditLink, PrintLink } from "@/components/forms/row-actions";
import { RecordCard, RecordList } from "@/components/layout/record-card";
import { ItemLines } from "@/components/layout/item-lines";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Returns & adjustments" };

export default function Page({ searchParams }: PageProps<"/returns">) {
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
  const tab = sp.tab === "adjustments" ? "adjustments" : "returns";
  const todayIso = toISODate(today);
  const path = "/returns";
  const editId = owner && typeof sp.edit === "string" ? Number.parseInt(sp.edit, 10) : NaN;
  const tabs = [
    { href: buildHref(path, sp, { tab: null }, ["page", "edit", "q", "dir", "party", "item", "reason"]), label: "Returns", active: tab === "returns" },
    { href: buildHref(path, sp, { tab: "adjustments" }, ["page", "edit", "q", "dir", "party", "item", "reason"]), label: "Stock adjustments", active: tab === "adjustments" },
  ];

  return (
    <>
      <PageHeader title="Returns & adjustments" description="Change stock only - money and profit are not affected by adjustments. Returns reduce sales or purchases.">
        <DateRangeFilter from={toISODate(range.from)} to={toISODate(range.to)} today={todayIso} />
        {tab === "returns" ? <ReturnButtons today={todayIso} /> : <AdjustmentButton today={todayIso} />}
      </PageHeader>
      <UnderlineTabs items={tabs} />
      {tab === "returns" ? (
        <ReturnsTab sp={sp} range={range} owner={owner} editId={editId} todayIso={todayIso} path={path} />
      ) : (
        <AdjustmentsTab sp={sp} range={range} owner={owner} editId={editId} todayIso={todayIso} path={path} />
      )}
    </>
  );
}

/** Recent invoices and purchase bills that a credit or debit note can be linked to (cancelled invoices are hidden). */
async function againstDocs(): Promise<{ sales: AgainstDoc[]; purchases: AgainstDoc[] }> {
  const take = 1500;
  const [out, inc] = await Promise.all([
    db.outgoing.findMany({ orderBy: [{ date: "desc" }, { id: "desc" }], take, select: { id: true, partyId: true, date: true, amount: true, invoiceNo: true, challanNo: true } }),
    db.incoming.findMany({ orderBy: [{ date: "desc" }, { id: "desc" }], take, select: { id: true, partyId: true, date: true, amount: true, billNo: true } }),
  ]);
  return {
    sales: out.map((o) => ({ id: o.id, partyId: o.partyId, label: `${o.invoiceNo || o.challanNo || `#${o.id}`} · ${fmtDate(o.date)} · ${money(num(o.amount))}` })),
    purchases: inc.map((i) => ({ id: i.id, partyId: i.partyId, label: `${i.billNo || `#${i.id}`} · ${fmtDate(i.date)} · ${money(num(i.amount))}` })),
  };
}

async function ReturnButtons({ today }: { today: string }) {
  const [clients, suppliers, items, against] = await Promise.all([getParties("CLIENT"), getParties("SUPPLIER"), getItems(), againstDocs()]);
  return (
    <>
      <EntryDialog title="Client return" triggerLabel="Client return" action={saveReturn} wide shortcut="return">
        <ReturnFields today={today} direction="FROM_CLIENT" parties={clients} items={priced(items, "sell")} against={against.sales} />
      </EntryDialog>
      <EntryDialog title="Supplier return" triggerLabel="Supplier return" triggerVariant="outline" action={saveReturn} wide>
        <ReturnFields today={today} direction="TO_SUPPLIER" parties={suppliers} items={priced(items, "buy")} against={against.purchases} />
      </EntryDialog>
    </>
  );
}

async function AdjustmentButton({ today }: { today: string }) {
  const items = await getItems();
  return (
    <EntryDialog title="Stock adjustment" triggerLabel="Adjustment" action={saveAdjustment}>
      <AdjustmentFields today={today} items={items} />
    </EntryDialog>
  );
}

type TabProps = {
  sp: Record<string, string | string[] | undefined>;
  range: { from: Date; to: Date };
  owner: boolean;
  editId: number;
  todayIso: string;
  path: string;
};

async function ReturnsTab({ sp, range, owner, editId, todayIso, path }: TabProps) {
  const where = returnWhere(sp, range);
  const locP = locationFilter(); // runs alongside the queries below
  const [paged, fromClients, toSuppliers, parties, items, editRow, against] = await Promise.all([
    pagedRows(sp, () => db.returnDoc.count({ where }), (skip, take) =>
      db.returnDoc.findMany({
        where,
        orderBy: [{ date: "desc" }, { id: "desc" }],
        skip,
        take,
        include: { party: true, lines: { include: { item: true } } },
      })),
    db.returnDoc.aggregate({ where: { AND: [where, { direction: "FROM_CLIENT" }] }, _sum: { amount: true }, _count: true }),
    db.returnDoc.aggregate({ where: { AND: [where, { direction: "TO_SUPPLIER" }] }, _sum: { amount: true }, _count: true }),
    getParties(undefined, { includeInactive: true }),
    getItems({ includeInactive: true }),
    Number.isFinite(editId) ? db.returnDoc.findUnique({ where: { id: editId }, include: { lines: true } }) : Promise.resolve(null),
    Number.isFinite(editId) ? againstDocs() : Promise.resolve({ sales: [], purchases: [] }),
  ]);
  const { rows, info } = paged;
  const total = info.total;
  const fc = num(fromClients._sum.amount);
  const ts = num(toSuppliers._sum.amount);
  const change = ts - fc;
  return (
    <>
      {editRow && (
        <EntryDialog key={editRow.id} edit id={editRow.id} title="Edit return" action={saveReturn} wide>
          <ReturnFields
            today={todayIso}
            direction={editRow.direction === "TO_SUPPLIER" ? "TO_SUPPLIER" : "FROM_CLIENT"}
            parties={parties.filter((p) => p.type === (editRow.direction === "TO_SUPPLIER" ? "SUPPLIER" : "CLIENT") && (p.active || p.id === editRow.partyId))}
            items={priced(items.filter((i) => i.active || editRow.lines.some((l) => l.itemId === i.id)), editRow.direction === "TO_SUPPLIER" ? "buy" : "sell")}
            row={editRow}
            against={editRow.direction === "TO_SUPPLIER" ? against.purchases : against.sales}
          />
        </EntryDialog>
      )}
      <FilterBar
        excelKind="returns"
        searchPlaceholder="Search reference, reason, party, item…"
        filters={[
          {
            key: "dir",
            label: "directions",
            options: [
              { value: "FROM_CLIENT", label: "From client" },
              { value: "TO_SUPPLIER", label: "To supplier" },
            ],
          },
          { key: "party", label: "parties", options: parties.map((p) => ({ value: String(p.id), label: p.name })) },
          { key: "item", label: "items", options: items.map((i) => ({ value: String(i.id), label: i.name })) },
          await locP,
        ]}
      />
      <KpiGrid>
        <Kpi label="Returned by clients" value={money(fc)} sub={`${fromClients._count} returns · reduces sales`} icon={<ArrowDownLeft />} accent="orange" />
        <Kpi label="Returned to suppliers" value={money(ts)} sub={`${toSuppliers._count} returns · reduces purchases`} icon={<ArrowUpRight />} accent="indigo" />
        <Kpi label="Return documents" value={total} icon={<FileText />} accent="violet" />
        <Kpi label="Change to profit" value={money(change)} icon={<Scale />} accent={change >= 0 ? "green" : "red"} tone={change < 0 ? "bad" : undefined} />
      </KpiGrid>
      <RecordList count={rows.length} empty="No returns match.">
        {rows.map((r) => (
          <RecordCard
            key={r.id}
            tone={r.direction === "FROM_CLIENT" ? "orange" : "violet"}
            title={r.party.name}
            subtitle={fmtDate(r.date)}
            badges={r.direction === "FROM_CLIENT" ? <Badge variant="secondary">↩ From client</Badge> : <Badge variant="outline">↪ To supplier</Badge>}
            amount={money(r.amount)}
            details={[
              { label: "Items", value: <ItemLines lines={r.lines} />, full: true },
              { label: r.direction === "FROM_CLIENT" ? "Against challan" : "Against bill", value: r.reference },
              { label: "Reason", value: r.reason },
              { label: "Note", value: r.note, full: true },
            ]}
            actions={
              <>
                <PrintLink href={`/print/return/${r.id}`} label={r.direction === "FROM_CLIENT" ? "Print credit note" : "Print debit note"} />
                {owner && (
                  <>
                    <EditLink href={buildHref(path, sp, { edit: r.id })} />
                    <DeleteButton entity="returnDoc" id={r.id} />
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

async function AdjustmentsTab({ sp, range, owner, editId, todayIso, path }: TabProps) {
  const where = adjustmentWhere(sp, range);
  const [paged, byReason, items, editRow] = await Promise.all([
    pagedRows(sp, () => db.stockAdjustment.count({ where }), (skip, take) =>
      db.stockAdjustment.findMany({
        where,
        orderBy: [{ date: "desc" }, { id: "desc" }],
        skip,
        take,
        include: { item: true, createdBy: true },
      })),
    db.stockAdjustment.groupBy({ by: ["reason"], where, _count: true }),
    getItems({ includeInactive: true }),
    Number.isFinite(editId) ? db.stockAdjustment.findUnique({ where: { id: editId } }) : Promise.resolve(null),
  ]);
  const { rows, info } = paged;
  const count = (r: string) => byReason.find((x) => x.reason === r)?._count ?? 0;
  return (
    <>
      {editRow && (
        <EntryDialog key={editRow.id} edit id={editRow.id} title="Edit stock adjustment" action={saveAdjustment}>
          <AdjustmentFields today={todayIso} items={items.filter((i) => i.active || i.id === editRow.itemId)} row={editRow} />
        </EntryDialog>
      )}
      <FilterBar
        excelKind="adjustments"
        searchPlaceholder="Search item, note…"
        filters={[
          { key: "item", label: "items", options: items.map((i) => ({ value: String(i.id), label: i.name })) },
          {
            key: "reason",
            label: "reasons",
            options: Object.entries(ADJUST_REASON_LABEL).map(([value, label]) => ({ value, label })),
          },
        ]}
      />
      <KpiGrid>
        <Kpi label="Damaged" value={count("DAMAGE")} icon={<Flame />} accent="red" />
        <Kpi label="Shortage" value={count("SHORTAGE")} icon={<PackageMinus />} accent="orange" />
        <Kpi label="Excess found" value={count("EXCESS")} icon={<PackagePlus />} accent="green" />
        <Kpi label="Count corrections" value={count("CORRECTION")} icon={<ClipboardCheck />} accent="blue" />
      </KpiGrid>
      <RecordList count={rows.length} empty="No adjustments match.">
        {rows.map((r) => {
          const q = num(r.quantity);
          return (
            <RecordCard
              key={r.id}
              tone={q < 0 ? "rose" : "green"}
              title={r.item.name}
              subtitle={fmtDate(r.date)}
              badges={<Badge variant="outline">{ADJUST_REASON_LABEL[r.reason] ?? r.reason}</Badge>}
              amount={
                <span className={cn(q < 0 ? "text-rose-600 dark:text-rose-400" : "text-emerald-600 dark:text-emerald-400")}>
                  {q > 0 ? "+" : ""}
                  {qty(q)} {r.item.unit}
                </span>
              }
              details={[
                { label: "Note", value: r.note, full: true },
                { label: "Entered by", value: r.createdBy?.name },
              ]}
              actions={
                owner ? (
                  <>
                    <EditLink href={buildHref(path, sp, { edit: r.id })} />
                    <DeleteButton entity="stockAdjustment" id={r.id} />
                  </>
                ) : undefined
              }
            />
          );
        })}
      </RecordList>
      <Pagination info={info} path={path} sp={sp} />
    </>
  );
}
