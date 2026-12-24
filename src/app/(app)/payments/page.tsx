import { Suspense } from "react";
import type { Metadata } from "next";
import { ArrowDownLeft, ArrowUpRight, Banknote, Scale } from "lucide-react";
import { db } from "@/lib/db";
import { requireUser, isOwner } from "@/lib/auth";
import { requestRange } from "@/lib/request";
import { notBounced, paymentWhere } from "@/lib/filters";
import { pagedRows } from "@/lib/paged";
import { getOptions, getParties, getPaymentBreakdown, getPendingCheques, num } from "@/lib/queries";
import { monthsBetween, monthLabel, startOfMonth, fmtDate, toISODate } from "@/lib/dates";
import { money } from "@/lib/money";
import { buildHref } from "@/lib/url";
import { savePayment } from "@/app/actions";
import { PageHeader, Panel, Kpi, KpiGrid } from "@/components/layout/page";
import { DateRangeFilter } from "@/components/layout/date-range-filter";
import { FilterBar } from "@/components/layout/filter-bar";
import { locationFilter } from "@/lib/location";
import { Pagination } from "@/components/layout/pagination";
import { Loading } from "@/components/layout/loading";
import { EntryDialog } from "@/components/forms/entry-dialog";
import { PaymentFields } from "@/components/forms/entity-fields";
import { DeleteButton, EditLink } from "@/components/forms/row-actions";
import { ChequeActions } from "@/components/forms/cheque-actions";
import { BarTrend, Donut } from "@/components/charts/charts";
import { ChequeBadge } from "@/components/layout/badges";
import { RecordCard, RecordList } from "@/components/layout/record-card";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Payments" };

export default function Page({ searchParams }: PageProps<"/payments">) {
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
  const where = paymentWhere(sp, range);
  const locP = locationFilter(); // runs alongside the queries below
  const editId = owner && typeof sp.edit === "string" ? Number.parseInt(sp.edit, 10) : NaN;

  const [paged, inAgg, outAgg, chartRows, pending, parties, modes, terms, byMode, byTerm, editRow] = await Promise.all([
    pagedRows(sp, () => db.payment.count({ where }), (skip, take) =>
      db.payment.findMany({
        where,
        orderBy: [{ date: "desc" }, { id: "desc" }],
        skip,
        take,
        include: { party: true, mode: true, term: true, createdBy: true },
      })),
    db.payment.aggregate({ where: { AND: [where, notBounced, { direction: "IN" }] }, _sum: { amount: true, tds: true } }),
    db.payment.aggregate({ where: { AND: [where, notBounced, { direction: "OUT" }] }, _sum: { amount: true, tds: true } }),
    db.payment.findMany({ where: { AND: [where, notBounced] }, select: { date: true, amount: true, direction: true } }),
    getPendingCheques(),
    getParties(undefined, { includeInactive: true }),
    getOptions("PAYMENT_MODE", { includeInactive: true }),
    getOptions("PAYMENT_TERM", { includeInactive: true }),
    getPaymentBreakdown(range, "mode"),
    getPaymentBreakdown(range, "term"),
    Number.isFinite(editId) ? db.payment.findUnique({ where: { id: editId } }) : Promise.resolve(null),
  ]);
  const { rows, info } = paged;
  // a saved advance received can be adjusted against one of the client's invoices
  const editInvoices =
    editRow && editRow.direction === "IN" && editRow.advance
      ? (
          await db.outgoing.findMany({
            where: { partyId: editRow.partyId, date: { gte: editRow.date } },
            orderBy: [{ date: "asc" }, { id: "asc" }],
            take: 200,
            select: { id: true, date: true, invoiceNo: true, challanNo: true, amount: true },
          })
        ).map((o) => ({ id: o.id, label: `${o.invoiceNo || o.challanNo || `#${o.id}`} - ${fmtDate(o.date)} - ${money(o.amount)}` }))
      : undefined;
  const locF = await locP;
  const total = info.total;

  const months = monthsBetween(range.from, range.to);
  const idx = new Map(months.map((m, i) => [m.getTime(), i]));
  const chart = months.map((m) => ({ month: monthLabel(m), Received: 0, Paid: 0 }));
  for (const r of chartRows) {
    const i = idx.get(startOfMonth(r.date).getTime());
    if (i === undefined) continue;
    if (r.direction === "IN") chart[i].Received += num(r.amount);
    else chart[i].Paid += num(r.amount);
  }

  const received = num(inAgg._sum.amount);
  const paid = num(outAgg._sum.amount);
  // TDS is not cash: clients deducted it (claim it from the income tax department), or we did (deposit it)
  const tdsIn = num(inAgg._sum.tds);
  const tdsOut = num(outAgg._sum.tds);
  const net = received - paid;
  const todayIso = toISODate(today);
  const path = "/payments";
  const clients = parties.filter((p) => p.type === "CLIENT");
  const suppliers = parties.filter((p) => p.type === "SUPPLIER");
  const activeModes = modes.filter((m) => m.active || m.id === editRow?.modeId);
  const activeTerms = terms.filter((m) => m.active || m.id === editRow?.termId);

  return (
    <>
      <PageHeader title="Payments" description="Money received from clients and paid to suppliers - cash, online, bank or cheque; daily, monthly or partial.">
        <DateRangeFilter from={toISODate(range.from)} to={toISODate(range.to)} today={todayIso} />
        <EntryDialog title="Payment received" triggerLabel="Received" action={savePayment} shortcut="receipt">
          <PaymentFields today={todayIso} direction="IN" parties={clients.filter((p) => p.active)} modes={modes.filter((m) => m.active)} terms={terms.filter((m) => m.active)} />
        </EntryDialog>
        <EntryDialog title="Payment made" triggerLabel="Paid" triggerVariant="outline" action={savePayment} shortcut="payment">
          <PaymentFields today={todayIso} direction="OUT" parties={suppliers.filter((p) => p.active)} modes={modes.filter((m) => m.active)} terms={terms.filter((m) => m.active)} />
        </EntryDialog>
      </PageHeader>
      {editRow && (
        <EntryDialog key={editRow.id} edit id={editRow.id} title="Edit payment" action={savePayment}>
          <PaymentFields
            today={todayIso}
            direction={editRow.direction === "OUT" ? "OUT" : "IN"}
            parties={(editRow.direction === "OUT" ? suppliers : clients).filter((p) => p.active || p.id === editRow.partyId)}
            modes={activeModes}
            terms={activeTerms}
            invoices={editInvoices}
            row={editRow}
          />
        </EntryDialog>
      )}
      <FilterBar
        excelKind="payments"
        searchPlaceholder="Search party, reference, cheque…"
        filters={[
          {
            key: "dir",
            label: "directions",
            options: [
              { value: "IN", label: "Received" },
              { value: "OUT", label: "Paid" },
            ],
          },
          { key: "party", label: "parties", options: parties.map((p) => ({ value: String(p.id), label: `${p.name} (${p.type === "CLIENT" ? "client" : "supplier"})` })) },
          { key: "mode", label: "modes", options: modes.map((m) => ({ value: String(m.id), label: m.name })) },
          { key: "term", label: "terms", options: terms.map((m) => ({ value: String(m.id), label: m.name })) },
          {
            key: "cheque",
            label: "cheques",
            options: [
              { value: "ANY", label: "Any cheque" },
              { value: "PENDING", label: "Not cleared" },
              { value: "CLEARED", label: "Cleared" },
              { value: "BOUNCED", label: "Bounced" },
            ],
          },
          locF,
        ]}
      />
      <KpiGrid>
        <Kpi label="Received from clients" value={money(received)} sub={tdsIn ? `TDS receivable ${money(tdsIn)}` : undefined} icon={<ArrowDownLeft />} accent="sky" />
        <Kpi label="Paid to suppliers" value={money(paid)} sub={tdsOut ? `TDS payable ${money(tdsOut)}` : undefined} icon={<ArrowUpRight />} accent="indigo" />
        <Kpi label="Net cash flow" value={money(net)} icon={<Scale />} accent={net >= 0 ? "green" : "red"} tone={net < 0 ? "bad" : undefined} />
        <Kpi
          label="Cheques not cleared"
          value={money(pending.amount)}
          sub={`${pending.count} cheques · ${total} transactions in period`}
          icon={<Banknote />}
          accent="amber"
        />
      </KpiGrid>
      <Panel title="Received vs paid by month" className="mb-5">
        <BarTrend
          data={chart}
          series={[
            { key: "Received", color: "var(--series-1)" },
            { key: "Paid", color: "var(--series-2)" },
          ]}
        />
      </Panel>
      <div className="mb-5 grid items-start gap-5 lg:grid-cols-2">
        <Panel title="Received by mode">
          <Donut data={byMode} />
        </Panel>
        <Panel title="Received by terms">
          <Donut data={byTerm} />
        </Panel>
      </div>
      <RecordList count={rows.length} empty="No payments match.">
        {rows.map((r) => (
          <RecordCard
            key={r.id}
            tone={r.chequeStatus === "BOUNCED" ? "rose" : r.direction === "IN" ? "sky" : "indigo"}
            title={r.party.name}
            subtitle={`${fmtDate(r.date)} · ${r.mode?.name ?? "Payment"}${r.chequeNo ? ` · Chq ${r.chequeNo}` : ""}`}
            badges={
              <>
                {r.direction === "IN" ? (
                  <Badge className="border-sky-500/25 bg-sky-500/12 text-sky-700 dark:text-sky-300">↓ Received</Badge>
                ) : (
                  <Badge className="border-indigo-500/25 bg-indigo-500/12 text-indigo-700 dark:text-indigo-300">↑ Paid</Badge>
                )}
                <ChequeBadge status={r.chequeStatus} />
              </>
            }
            amount={<span className={cn(r.chequeStatus === "BOUNCED" && "text-muted-foreground line-through")}>{money(r.amount)}</span>}
            details={[
              { label: "Terms", value: r.term?.name },
              { label: "Reference / UTR", value: r.reference },
              { label: "TDS", value: num(r.tds) ? `${money(r.tds)}${r.tdsSection ? ` (${r.tdsSection})` : ""}` : null },
              {
                label: "Advance GST",
                value: r.advance ? `${num(r.advanceGstRate)}% on ${money(r.advanceTaxable)}${r.adjustedOutgoingId ? " - adjusted" : " - not adjusted yet"}` : null,
              },
              { label: "Cheque no.", value: r.chequeNo },
              { label: "Bank", value: r.bankName },
              { label: "Cheque date", value: r.chequeDate ? fmtDate(r.chequeDate) : null },
              { label: "Entered by", value: r.createdBy?.name },
              { label: "Note", value: r.note, full: true },
            ]}
            actions={
              owner ? (
                <>
                  {r.chequeNo && r.chequeStatus === "PENDING" && <ChequeActions id={r.id} chequeNo={r.chequeNo} />}
                  <EditLink href={buildHref(path, sp, { edit: r.id })} />
                  <DeleteButton entity="payment" id={r.id} />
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
