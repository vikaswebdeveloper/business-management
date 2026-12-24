import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";
import { requireOwner } from "@/lib/auth";
import { requestRange, one } from "@/lib/request";
import { fmtDate, toISODate } from "@/lib/dates";
import { money, qty } from "@/lib/money";
import { paginate, type SP } from "@/lib/paginate";
import { buildHref } from "@/lib/url";
import { getAgeing, getBusiness } from "@/lib/queries";
import { reminderText } from "@/lib/whatsapp";
import { isReportKey, rateTotals, registerTotals, reportOf, stockSummaryTotals, type RateRow, type ReportKey } from "@/lib/reports";
import { loadDayBook, loadRateWise, loadRegister, loadStockSummary } from "@/lib/reports-server";
import { PageHeader, Panel, EmptyRow, TableWrap } from "@/components/layout/page";
import { DateRangeFilter } from "@/components/layout/date-range-filter";
import { FilterBar } from "@/components/layout/filter-bar";
import { Segmented } from "@/components/layout/segmented";
import { Pagination } from "@/components/layout/pagination";
import { Loading } from "@/components/layout/loading";
import { ExcelLink } from "@/components/layout/export-actions";
import { WhatsAppIcon } from "@/components/layout/whatsapp-button";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export async function generateMetadata({ params }: PageProps<"/reports/[report]">): Promise<Metadata> {
  const { report } = await params;
  return { title: isReportKey(report) ? reportOf(report).title : "Reports" };
}

export default function Page({ params, searchParams }: PageProps<"/reports/[report]">) {
  return (
    <Suspense fallback={<Loading />}>
      <Content params={params} searchParams={searchParams} />
    </Suspense>
  );
}

type Ctx = { sp: SP; range: { from: Date; to: Date }; path: string };

/** case-insensitive match of the search box against any of the texts */
function matches(sp: SP, ...texts: (string | null | undefined)[]) {
  const q = (one(sp, "q") ?? "").trim().toLowerCase();
  return !q || texts.some((t) => (t ?? "").toLowerCase().includes(q));
}

async function Content({ params, searchParams }: { params: Promise<{ report: string }>; searchParams: Promise<SP> }) {
  const { sp, range, today } = await requestRange(searchParams);
  await requireOwner();
  const { report } = await params;
  if (!isReportKey(report)) notFound();
  const meta = reportOf(report);
  const path = `/reports/${report}`;
  const ctx: Ctx = { sp, range, path };
  // outstanding is always as on today; every other report covers the chosen dates
  const dated = report !== "outstanding";
  return (
    <>
      <Link href="/reports" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-primary">
        <ArrowLeft className="size-4" /> All reports
      </Link>
      <PageHeader title={meta.title} description={meta.description}>
        {dated && <DateRangeFilter from={toISODate(range.from)} to={toISODate(range.to)} today={toISODate(today)} />}
        <ExcelLink kind={`reports/${report}`} />
      </PageHeader>
      <ReportBody report={report} ctx={ctx} />
    </>
  );
}

async function ReportBody({ report, ctx }: { report: ReportKey; ctx: Ctx }) {
  switch (report) {
    case "day-book":
      return <DayBook ctx={ctx} />;
    case "stock-summary":
      return <StockSummary ctx={ctx} />;
    case "outstanding":
      return <Outstanding ctx={ctx} />;
    case "sales-register":
      return <Register ctx={ctx} sales />;
    case "purchase-register":
      return <Register ctx={ctx} sales={false} />;
    case "gst-rates":
      return <GstRates ctx={ctx} />;
  }
}

const num = "text-right tabular-nums";

// ------------------------------------------------------------------ day book

const VOUCHER_TYPES = ["Sale", "Purchase", "Credit note", "Debit note", "Receipt", "Payment", "Expense", "Salary", "Journal"];

async function DayBook({ ctx }: { ctx: Ctx }) {
  const { sp, range, path } = ctx;
  const book = await loadDayBook(range);
  const type = one(sp, "type");
  const shown = book.rows.filter((v) => (!type || v.type === type) && matches(sp, v.party, v.no, v.details));
  const { rows, info } = paginate(shown, sp);
  return (
    <>
      <FilterBar filters={[{ key: "type", label: "vouchers", options: VOUCHER_TYPES.map((t) => ({ value: t, label: t })) }]} searchPlaceholder="Search party, number or details" />
      {book.byType.length > 0 && (
        <div className="mb-5 flex flex-wrap gap-2" data-daybook-types>
          {book.byType.map((t) => (
            <span key={t.type} className="rounded-full border bg-card px-3 py-1 text-xs">
              <span className="font-medium">{t.type}</span> <span className="text-muted-foreground">{t.count} · {money(t.amount)}</span>
            </span>
          ))}
        </div>
      )}
      <Panel contentClassName="px-0 md:px-2 lg:px-4">
        <TableWrap>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Voucher</TableHead>
                <TableHead>No.</TableHead>
                <TableHead>Party or account</TableHead>
                <TableHead>Details</TableHead>
                <TableHead className="text-right">Amount</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 && <EmptyRow cols={6} text="No vouchers in these dates." />}
              {rows.map((v) => (
                <TableRow key={v.key} data-voucher={v.type}>
                  <TableCell className="tabular-nums">{fmtDate(v.date)}</TableCell>
                  <TableCell>{v.type}</TableCell>
                  <TableCell>
                    {v.href ? (
                      <a href={v.href} target="_blank" rel="noreferrer" className="hover:text-primary hover:underline">
                        {v.no || "Open"}
                      </a>
                    ) : (
                      v.no
                    )}
                  </TableCell>
                  <TableCell className="font-medium">{v.party}</TableCell>
                  <TableCell className="max-w-xs whitespace-normal text-muted-foreground">{v.details}</TableCell>
                  <TableCell className={num}>{money(v.amount)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableWrap>
        <Pagination info={info} path={path} sp={sp} />
      </Panel>
    </>
  );
}

// ------------------------------------------------------------------ stock summary

async function StockSummary({ ctx }: { ctx: Ctx }) {
  const { sp, range, path } = ctx;
  const all = await loadStockSummary(range);
  const shown = all.filter((r) => matches(sp, r.name));
  const t = stockSummaryTotals(shown);
  const { rows, info } = paginate(shown, sp);
  return (
    <>
      <FilterBar filters={[]} searchPlaceholder="Search item" />
      <Panel contentClassName="px-0 md:px-2 lg:px-4">
        <TableWrap>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Item</TableHead>
                <TableHead className="text-right">Opening qty</TableHead>
                <TableHead className="text-right">Opening value</TableHead>
                <TableHead className="text-right">Inward qty</TableHead>
                <TableHead className="text-right">Inward value</TableHead>
                <TableHead className="text-right">Outward qty</TableHead>
                <TableHead className="text-right">Outward value</TableHead>
                <TableHead className="text-right">Closing qty</TableHead>
                <TableHead className="text-right">Closing value</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 && <EmptyRow cols={9} text="No items." />}
              {rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="font-medium">{r.name}</TableCell>
                  <TableCell className={num}>{`${qty(r.openingQty)} ${r.unit}`}</TableCell>
                  <TableCell className={num}>{money(r.openingValue)}</TableCell>
                  <TableCell className={num}>{qty(r.inQty)}</TableCell>
                  <TableCell className={num}>{money(r.inValue)}</TableCell>
                  <TableCell className={num}>{qty(r.outQty)}</TableCell>
                  <TableCell className={num}>{money(r.outValue)}</TableCell>
                  <TableCell className={`${num} font-medium`}>{`${qty(r.closingQty)} ${r.unit}`}</TableCell>
                  <TableCell className={`${num} font-medium`} data-closing-value>
                    {money(r.closingValue)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
            {shown.length > 0 && (
              <TableFooter>
                <TableRow>
                  <TableCell className="font-semibold">Total</TableCell>
                  <TableCell />
                  <TableCell className={num}>{money(t.openingValue)}</TableCell>
                  <TableCell />
                  <TableCell className={num}>{money(t.inValue)}</TableCell>
                  <TableCell />
                  <TableCell className={num}>{money(t.outValue)}</TableCell>
                  <TableCell />
                  <TableCell className={`${num} font-semibold`} data-total-closing>
                    {money(t.closingValue)}
                  </TableCell>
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

// ------------------------------------------------------------------ outstanding

async function Outstanding({ ctx }: { ctx: Ctx }) {
  const { sp, path } = ctx;
  const suppliers = one(sp, "side") === "payable";
  const [ageing, business] = await Promise.all([getAgeing(suppliers ? "SUPPLIER" : "CLIENT"), getBusiness()]);
  const shown = ageing.rows.filter((r) => r.total > 0.5 && matches(sp, r.name));
  const total = shown.reduce((s, r) => s + r.total, 0);
  const { rows, info } = paginate(shown, sp);
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <Segmented
          items={[
            { href: buildHref(path, sp, { side: null, page: null }), label: "Receivable (clients)", active: !suppliers },
            { href: buildHref(path, sp, { side: "payable", page: null }), label: "Payable (suppliers)", active: suppliers },
          ]}
        />
        <span className="text-sm text-muted-foreground">As on {fmtDate(ageing.asOf)}</span>
      </div>
      <FilterBar filters={[]} searchPlaceholder={suppliers ? "Search supplier" : "Search client"} />
      <Panel contentClassName="px-0 md:px-2 lg:px-4">
        <TableWrap>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{suppliers ? "Supplier" : "Client"}</TableHead>
                <TableHead>Oldest unpaid bill</TableHead>
                <TableHead className="text-right">Not due</TableHead>
                <TableHead className="text-right">1-30 days</TableHead>
                <TableHead className="text-right">31-60 days</TableHead>
                <TableHead className="text-right">61-90 days</TableHead>
                <TableHead className="text-right">90+ days</TableHead>
                <TableHead className="text-right">Total due</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 && <EmptyRow cols={9} text="Nothing outstanding." />}
              {rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell>
                    <Link href={`/ledger/${r.id}`} className="font-medium hover:text-primary hover:underline">
                      {r.name}
                    </Link>
                  </TableCell>
                  <TableCell className="tabular-nums">{r.oldestUnpaid ? fmtDate(r.oldestUnpaid) : "-"}</TableCell>
                  <TableCell className={num}>{money(r.notDue)}</TableCell>
                  <TableCell className={num}>{money(r.d1_30)}</TableCell>
                  <TableCell className={num}>{money(r.d31_60)}</TableCell>
                  <TableCell className={num}>{money(r.d61_90)}</TableCell>
                  <TableCell className={num}>{money(r.d90plus)}</TableCell>
                  <TableCell className={`${num} font-semibold`}>{money(r.total)}</TableCell>
                  <TableCell>
                    {!suppliers && (
                      <WhatsAppIcon
                        phone={r.phone}
                        text={reminderText(business.whatsappTemplate, {
                          name: r.name,
                          amount: money(r.total),
                          overdue: money(r.d1_30 + r.d31_60 + r.d61_90 + r.d90plus),
                          business: business.businessName,
                          date: fmtDate(ageing.asOf),
                          oldest: r.oldestUnpaid ? fmtDate(r.oldestUnpaid) : null,
                        })}
                      />
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
            {shown.length > 0 && (
              <TableFooter>
                <TableRow>
                  <TableCell colSpan={7} className="font-semibold">
                    Total
                  </TableCell>
                  <TableCell className={`${num} font-semibold`}>{money(total)}</TableCell>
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

// ------------------------------------------------------------------ registers

async function Register({ ctx, sales }: { ctx: Ctx; sales: boolean }) {
  const { sp, range, path } = ctx;
  const byParty = one(sp, "by") === "party";
  const all = await loadRegister(range, sales, byParty ? "party" : "item");
  const shown = all.filter((r) => matches(sp, r.name));
  const t = registerTotals(shown);
  const { rows, info } = paginate(shown, sp);
  const partyWord = sales ? "Client" : "Supplier";
  return (
    <>
      <div className="mb-4">
        <Segmented
          items={[
            { href: buildHref(path, sp, { by: null, page: null }), label: "Item-wise", active: !byParty },
            { href: buildHref(path, sp, { by: "party", page: null }), label: `${partyWord}-wise`, active: byParty },
          ]}
        />
      </div>
      <FilterBar filters={[]} searchPlaceholder={byParty ? `Search ${partyWord.toLowerCase()}` : "Search item"} />
      <Panel contentClassName="px-0 md:px-2 lg:px-4" description={sales ? "Credit notes are taken off." : "Debit notes are taken off."}>
        <TableWrap>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{byParty ? partyWord : "Item"}</TableHead>
                {!byParty && <TableHead className="text-right">Quantity</TableHead>}
                <TableHead className="text-right">Taxable value</TableHead>
                <TableHead className="text-right">GST</TableHead>
                <TableHead className="text-right">Total</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 && <EmptyRow cols={byParty ? 4 : 5} text="Nothing in these dates." />}
              {rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="font-medium">{byParty ? <Link href={`/ledger/${r.id}`} className="hover:text-primary hover:underline">{r.name}</Link> : r.name}</TableCell>
                  {!byParty && <TableCell className={num}>{`${qty(r.qty)} ${r.unit ?? ""}`}</TableCell>}
                  <TableCell className={num}>{money(r.taxable)}</TableCell>
                  <TableCell className={num}>{money(r.tax)}</TableCell>
                  <TableCell className={`${num} font-medium`}>{money(r.total)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
            {shown.length > 0 && (
              <TableFooter>
                <TableRow>
                  <TableCell className="font-semibold">Total</TableCell>
                  {!byParty && <TableCell />}
                  <TableCell className={`${num} font-semibold`} data-total-taxable>
                    {money(t.taxable)}
                  </TableCell>
                  <TableCell className={`${num} font-semibold`}>{money(t.tax)}</TableCell>
                  <TableCell className={`${num} font-semibold`}>{money(t.total)}</TableCell>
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

// ------------------------------------------------------------------ GST rate-wise

async function GstRates({ ctx }: { ctx: Ctx }) {
  const { sales, purchases } = await loadRateWise(ctx.range);
  return (
    <div className="grid gap-5">
      <RateTable title="Sales (less credit notes)" rows={sales} kind="sales" />
      <RateTable title="Purchases and expenses (less debit notes)" rows={purchases} kind="purchases" />
    </div>
  );
}

function RateTable({ title, rows, kind }: { title: string; rows: RateRow[]; kind: string }) {
  const t = rateTotals(rows);
  return (
    <Panel title={title} contentClassName="px-0 md:px-2 lg:px-4">
      <TableWrap>
        <Table data-rates={kind}>
          <TableHeader>
            <TableRow>
              <TableHead>Rate</TableHead>
              <TableHead className="text-right">Taxable value</TableHead>
              <TableHead className="text-right">IGST</TableHead>
              <TableHead className="text-right">CGST</TableHead>
              <TableHead className="text-right">SGST / UTGST</TableHead>
              <TableHead className="text-right">Cess</TableHead>
              <TableHead className="text-right">Total tax</TableHead>
              <TableHead className="text-right">Total</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 && <EmptyRow cols={8} text="Nothing in these dates." />}
            {rows.map((r) => (
              <TableRow key={r.key}>
                <TableCell className="font-medium">{r.label}</TableCell>
                <TableCell className={num}>{money(r.txval)}</TableCell>
                <TableCell className={num}>{money(r.iamt)}</TableCell>
                <TableCell className={num}>{money(r.camt)}</TableCell>
                <TableCell className={num}>{money(r.samt)}</TableCell>
                <TableCell className={num}>{money(r.csamt)}</TableCell>
                <TableCell className={num}>{money(r.tax)}</TableCell>
                <TableCell className={`${num} font-medium`}>{money(r.total)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
          {rows.length > 0 && (
            <TableFooter>
              <TableRow>
                <TableCell className="font-semibold">Total</TableCell>
                <TableCell className={`${num} font-semibold`} data-total-taxable>
                  {money(t.txval)}
                </TableCell>
                <TableCell className={num}>{money(t.iamt)}</TableCell>
                <TableCell className={num}>{money(t.camt)}</TableCell>
                <TableCell className={num}>{money(t.samt)}</TableCell>
                <TableCell className={num}>{money(t.csamt)}</TableCell>
                <TableCell className={`${num} font-semibold`}>{money(t.tax)}</TableCell>
                <TableCell className={`${num} font-semibold`}>{money(t.total)}</TableCell>
              </TableRow>
            </TableFooter>
          )}
        </Table>
      </TableWrap>
    </Panel>
  );
}
