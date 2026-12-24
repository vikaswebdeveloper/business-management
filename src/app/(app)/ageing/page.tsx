import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { requireOwner } from "@/lib/auth";
import { fresh } from "@/lib/request";
import { fmtDate, todayDate } from "@/lib/dates";
import { paginate } from "@/lib/paginate";
import { getAgeing, getBusiness } from "@/lib/queries";
import { reminderText } from "@/lib/whatsapp";
import { money } from "@/lib/money";
import { buildHref } from "@/lib/url";
import { PageHeader, Panel, EmptyRow, TableWrap } from "@/components/layout/page";
import { SectionTabs } from "@/components/layout/section-tabs";
import { Pagination } from "@/components/layout/pagination";
import { Loading } from "@/components/layout/loading";
import { Segmented } from "@/components/layout/segmented";
import { ExcelLink } from "@/components/layout/export-actions";
import { FilterBar } from "@/components/layout/filter-bar";
import { locationFilter, partyIdsAt } from "@/lib/location";
import { readLoc } from "@/lib/location-filter";
import { ageingTotals } from "@/lib/ageing-filter";
import { WhatsAppIcon } from "@/components/layout/whatsapp-button";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Dues ageing" };

export default function Page({ searchParams }: PageProps<"/ageing">) {
  return (
    <Suspense fallback={<Loading />}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

const BUCKETS = [
  { key: "notDue", label: "Not due yet", color: "bg-emerald-500", text: "text-emerald-600 dark:text-emerald-400", chip: "border-emerald-500/25 bg-emerald-500/10" },
  { key: "d1_30", label: "1-30 days overdue", color: "bg-amber-500", text: "text-amber-600 dark:text-amber-400", chip: "border-amber-500/25 bg-amber-500/10" },
  { key: "d31_60", label: "31-60 days overdue", color: "bg-orange-400", text: "text-orange-500", chip: "border-orange-400/25 bg-orange-400/10" },
  { key: "d61_90", label: "61-90 days overdue", color: "bg-orange-600", text: "text-orange-700 dark:text-orange-500", chip: "border-orange-600/25 bg-orange-600/10" },
  { key: "d90plus", label: "90+ days overdue", color: "bg-red-700", text: "text-red-700 dark:text-red-500", chip: "border-red-700/25 bg-red-700/10" },
] as const;

async function Content({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await fresh();
  const sp = await searchParams;
  await requireOwner();
  const isClient = sp.type !== "supplier";
  const today = todayDate();
  const type = isClient ? "CLIENT" : "SUPPLIER";
  const [ageing, business, locF, atLoc] = await Promise.all([getAgeing(type, today), getBusiness(), locationFilter(type), partyIdsAt(readLoc(sp.loc))]);
  const shown = atLoc ? ageing.rows.filter((r) => atLoc.has(r.id)) : ageing.rows;
  const totals = atLoc ? ageingTotals(shown) : ageing.totals;
  const { rows, info } = paginate(shown, sp);
  const path = "/ageing";
  const overdue = totals.d1_30 + totals.d31_60 + totals.d61_90 + totals.d90plus;
  const overduePct = totals.total > 0 ? (overdue / totals.total) * 100 : 0;
  const cell = (n: number, text: string) =>
    n > 0.5 ? <span className={text}>{money(n)}</span> : <span className="text-muted-foreground/40">-</span>;

  return (
    <>
      <SectionTabs section="ledger" active="/ageing" />
      <PageHeader title="Dues ageing" description="How old the unpaid bills are. Payments and returns are applied to the oldest bills first.">
        <Segmented
          items={[
            { href: buildHref(path, {}, { type: null }), label: "Clients (receivable)", active: isClient },
            { href: buildHref(path, {}, { type: "supplier" }), label: "Suppliers (payable)", active: !isClient },
          ]}
        />
        <ExcelLink kind="ageing" extra={isClient ? {} : { type: "supplier" }} />
      </PageHeader>
      <FilterBar noSearch filters={[locF]} />

      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {BUCKETS.map((b) => (
          <div key={b.key} className={cn("rounded-xl border px-3 py-2.5", b.chip)}>
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <span className={cn("size-2 rounded-full", b.color)} />
              {b.label}
            </div>
            <div className={cn("mt-1 text-lg font-semibold tabular-nums", b.text)}>{money(totals[b.key])}</div>
          </div>
        ))}
        <div className="col-span-2 rounded-xl border bg-card px-3 py-2.5 shadow-sm md:col-span-1">
          <div className="text-xs text-muted-foreground">Total {isClient ? "receivable" : "payable"}</div>
          <div className="mt-1 text-lg font-semibold tabular-nums" data-testid="ageing-total">{money(totals.total)}</div>
        </div>
      </div>

      <Panel
        title="Split by age"
        description={`${money(overdue)} (${overduePct.toFixed(0)}%) is overdue · as on ${fmtDate(today)}`}
        className="mb-5"
      >
        {totals.total > 0 ? (
          <>
            <div className="flex h-4 w-full gap-0.5 overflow-hidden rounded-full bg-card">
              {BUCKETS.map((b) =>
                totals[b.key] > 0 ? (
                  <div key={b.key} className={b.color} style={{ width: `${(totals[b.key] / totals.total) * 100}%` }} title={`${b.label}: ${money(totals[b.key])}`} />
                ) : null,
              )}
            </div>
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
              {BUCKETS.map((b) => (
                <span key={b.key} className="inline-flex items-center gap-1.5 text-muted-foreground">
                  <span className={cn("size-2.5 rounded-full", b.color)} />
                  {b.label.replace(" overdue", "")}
                  <span className="tabular-nums text-foreground">{totals.total ? ((totals[b.key] / totals.total) * 100).toFixed(0) : 0}%</span>
                </span>
              ))}
            </div>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">Nothing is pending.</p>
        )}
      </Panel>

      <Panel contentClassName="px-0 md:px-2 lg:px-4">
        <TableWrap>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead className="hidden text-right xl:table-cell">Credit days</TableHead>
                <TableHead className="hidden text-right xl:table-cell">Not due</TableHead>
                <TableHead className="text-right">1-30</TableHead>
                <TableHead className="text-right">31-60</TableHead>
                <TableHead className="text-right">61-90</TableHead>
                <TableHead className="text-right">90+</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 && <EmptyRow cols={9} text="No dues. Everything is settled." />}
              {rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell>
                    <Link href={`/ledger/${r.id}`} className="font-medium hover:text-primary hover:underline">
                      {r.name}
                    </Link>
                    <div className="text-xs text-muted-foreground">
                      {r.oldestOverdueDays > 0 ? `Oldest ${r.oldestOverdueDays} days overdue` : "Nothing overdue"}
                    </div>
                  </TableCell>
                  <TableCell className="hidden text-right tabular-nums xl:table-cell">{r.creditDays}</TableCell>
                  <TableCell className="hidden text-right tabular-nums xl:table-cell">{cell(r.notDue, "text-emerald-600 dark:text-emerald-400")}</TableCell>
                  <TableCell className="text-right tabular-nums">{cell(r.d1_30, "text-amber-600 dark:text-amber-400")}</TableCell>
                  <TableCell className="text-right tabular-nums">{cell(r.d31_60, "text-orange-500")}</TableCell>
                  <TableCell className="text-right tabular-nums">{cell(r.d61_90, "text-orange-700 dark:text-orange-500")}</TableCell>
                  <TableCell className="text-right tabular-nums">{cell(r.d90plus, "text-red-700 dark:text-red-500")}</TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">{money(r.total)}</TableCell>
                  <TableCell>
                    {isClient && (
                      <WhatsAppIcon
                        phone={r.phone}
                        text={reminderText(business.whatsappTemplate, {
                          name: r.name,
                          amount: money(r.total),
                          overdue: money(r.d1_30 + r.d31_60 + r.d61_90 + r.d90plus),
                          business: business.businessName,
                          date: fmtDate(today),
                          oldest: r.oldestUnpaid ? fmtDate(r.oldestUnpaid) : null,
                        })}
                      />
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
            {ageing.rows.length > 0 && (
              <TableFooter>
                <TableRow>
                  <TableCell className="font-semibold">Total</TableCell>
                  <TableCell className="hidden xl:table-cell" />
                  <TableCell className="hidden text-right tabular-nums xl:table-cell">{money(totals.notDue)}</TableCell>
                  <TableCell className="text-right tabular-nums">{money(totals.d1_30)}</TableCell>
                  <TableCell className="text-right tabular-nums">{money(totals.d31_60)}</TableCell>
                  <TableCell className="text-right tabular-nums">{money(totals.d61_90)}</TableCell>
                  <TableCell className="text-right tabular-nums">{money(totals.d90plus)}</TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">{money(totals.total)}</TableCell>
                  <TableCell />
                </TableRow>
              </TableFooter>
            )}
          </Table>
        </TableWrap>
        <Pagination info={info} path={path} sp={sp} />
      </Panel>
    </>
  );
}
