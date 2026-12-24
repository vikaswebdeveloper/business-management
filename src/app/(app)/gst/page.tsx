import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { AlertTriangle, ArrowDownToLine, ArrowUpFromLine, CalendarClock, Landmark } from "lucide-react";
import { PageHeader, Panel, Kpi, KpiGrid, TableWrap } from "@/components/layout/page";
import { Loading } from "@/components/layout/loading";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { fmtDate } from "@/lib/dates";
import { money } from "@/lib/money";
import { buildGstr3b, cmp08, dueDates, sgstLabel, taxTotal } from "@/lib/gst-math";
import { gstWarnings, loadGst } from "@/lib/gst-reports";
import { applyItcAdjustments } from "@/lib/gst-itc";
import { itcAdjustments } from "@/lib/gst-round2";
import { stateName } from "@/lib/gst";
import { GstTabs, Period, gstPage, m2, type SP } from "./_parts/common";

export const metadata: Metadata = { title: "GST returns" };

export default function Page({ searchParams }: PageProps<"/gst">) {
  return (
    <Suspense fallback={<Loading />}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

async function Content({ searchParams }: { searchParams: Promise<SP> }) {
  const { period, ctx, today, composition } = await gstPage(searchParams);
  const data = await loadGst(period);
  const warn = await gstWarnings(period, ctx.scheme, data.sales);
  const r = applyItcAdjustments(buildGstr3b(data, ctx.sellerState), await itcAdjustments(period));
  const output = taxTotal(r.a) + taxTotal(r.b) + taxTotal(r.d);
  const credit = taxTotal(r.itcNet);
  const cash = r.setOff.cash;
  const cashTotal = cash.i + cash.c + cash.s + cash.cs + taxTotal(r.d);
  const comp = composition ? cmp08(data.sales, data.creditNotes, data.purchases, 1) : null;
  const dues = dueDates(period, composition);
  const heads: { key: "i" | "c" | "s" | "cs"; label: string }[] = [
    { key: "i", label: "IGST" },
    { key: "c", label: "CGST" },
    { key: "s", label: sgstLabel(ctx.sellerState) },
    { key: "cs", label: "Cess" },
  ];

  return (
    <div data-gst-overview>
      <PageHeader title="GST returns" description={`Tax collected on sales, input tax credit on purchases, and what is due for ${period.label}.`}>
        <Period period={period} today={today} />
      </PageHeader>
      <GstTabs active="/gst" period={period} composition={composition} />

      {ctx.scheme === "UNREGISTERED" && (
        <Panel className="mb-5">
          <p className="text-sm">
            This business is not registered for GST. Add the GSTIN in{" "}
            <Link className="text-primary hover:underline" href="/settings">
              Settings
            </Link>{" "}
            to charge GST on bills and prepare returns.
          </p>
        </Panel>
      )}

      <KpiGrid>
        {composition && comp ? (
          <>
            <Kpi label="Turnover (sales less returns)" value={money(comp.turnover)} icon={<ArrowUpFromLine />} accent="blue" />
            <Kpi label="Tax at 1% (CGST + SGST)" value={money(comp.cgst + comp.sgst)} icon={<Landmark />} accent="orange" />
            <Kpi label="Reverse charge tax" value={money(taxTotal(comp.reverseCharge))} icon={<ArrowDownToLine />} accent="violet" />
            <Kpi label="Total to pay" value={money(comp.totalPayable)} icon={<CalendarClock />} accent="red" />
          </>
        ) : (
          <>
            <Kpi label="Tax on sales" value={money(output)} sub={`on ${money(r.a.txval + r.b.txval)} taxable sales`} icon={<ArrowUpFromLine />} accent="blue" />
            <Kpi label="Input tax credit" value={money(credit)} sub="purchases and expenses, net" icon={<ArrowDownToLine />} accent="green" />
            <Kpi label="To pay in cash" value={money(cashTotal)} icon={<Landmark />} accent={cashTotal > 0 ? "orange" : "green"} />
            <Kpi label="Credit carried forward" value={money(r.setOff.balance.i + r.setOff.balance.c + r.setOff.balance.s + r.setOff.balance.cs)} icon={<CalendarClock />} accent="violet" />
          </>
        )}
      </KpiGrid>

      <div className="mb-5 grid items-start gap-5 xl:grid-cols-2">
        {!composition && (
          <Panel title="Tax payable by head" description="After using input tax credit in the order the law requires">
            <TableWrap>
              <Table data-gst-heads>
                <TableHeader>
                  <TableRow>
                    <TableHead>Tax</TableHead>
                    <TableHead className="text-right">On sales</TableHead>
                    <TableHead className="text-right">Credit</TableHead>
                    <TableHead className="text-right">Cash to pay</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {heads.map((h) => (
                    <TableRow key={h.key}>
                      <TableCell>{h.label}</TableCell>
                      <TableCell className="text-right tabular-nums">{m2(r.setOff.liability[h.key])}</TableCell>
                      <TableCell className="text-right tabular-nums">{m2(r.setOff.credit[h.key])}</TableCell>
                      <TableCell className="text-right font-medium tabular-nums">{m2(cash[h.key])}</TableCell>
                    </TableRow>
                  ))}
                  {taxTotal(r.d) > 0 && (
                    <TableRow>
                      <TableCell>Reverse charge (always in cash)</TableCell>
                      <TableCell />
                      <TableCell />
                      <TableCell className="text-right font-medium tabular-nums">{m2(taxTotal(r.d))}</TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </TableWrap>
          </Panel>
        )}

        <Panel title="Due dates" description={`For ${period.label}${ctx.sellerState ? `, ${stateName(ctx.sellerState)}` : ""}`}>
          <ul className="grid gap-2 text-sm" data-gst-due>
            {dues.map((d) => (
              <li key={d.name} className="flex items-center justify-between gap-4 rounded-lg border px-3 py-2">
                <span>{d.name}</span>
                <span className={d.date < today ? "font-medium text-red-600 dark:text-red-400" : "font-medium"}>{fmtDate(d.date)}</span>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      {(warn.partiesWithoutGstin.length > 0 ||
        warn.invalidGstins.length > 0 ||
        warn.itemsWithoutHsn.length > 0 ||
        warn.itemsShortHsn.length > 0 ||
        warn.salesWithoutInvoiceNo > 0 ||
        warn.ewayPending.length > 0) && (
        <Panel
          title={
            <span className="inline-flex items-center gap-2">
              <AlertTriangle className="size-4 text-amber-600" /> Fix before filing
            </span>
          }
          className="mb-5"
        >
          <ul className="grid gap-2 text-sm" data-gst-warnings>
            {warn.partiesWithoutGstin.length > 0 && (
              <li>
                <strong>{warn.partiesWithoutGstin.length}</strong> registered {warn.partiesWithoutGstin.length === 1 ? "party has" : "parties have"} no valid GSTIN:{" "}
                {warn.partiesWithoutGstin.slice(0, 8).map((p) => p.name).join(", ")}
                {warn.partiesWithoutGstin.length > 8 ? " and more" : ""}. Their sales would be reported as B2C.{" "}
                <Link className="text-primary hover:underline" href="/settings?tab=clients">
                  Edit clients and suppliers
                </Link>
              </li>
            )}
            {warn.itemsWithoutHsn.length > 0 && (
              <li>
                <strong>{warn.itemsWithoutHsn.length}</strong> {warn.itemsWithoutHsn.length === 1 ? "product has" : "products have"} no HSN code:{" "}
                {warn.itemsWithoutHsn.slice(0, 8).map((p) => p.name).join(", ")}
                {warn.itemsWithoutHsn.length > 8 ? " and more" : ""}.{" "}
                <Link className="text-primary hover:underline" href="/settings?tab=items">
                  Edit products
                </Link>
              </li>
            )}
            {warn.invalidGstins.length > 0 && (
              <li data-warn-invalid-gstin>
                <strong>{warn.invalidGstins.length}</strong> {warn.invalidGstins.length === 1 ? "party has" : "parties have"} a GSTIN that is not valid:{" "}
                {warn.invalidGstins.slice(0, 8).map((p) => p.name).join(", ")}
                {warn.invalidGstins.length > 8 ? " and more" : ""}. Check the number on the GST portal.{" "}
                <Link className="text-primary hover:underline" href="/settings?tab=clients">
                  Edit clients and suppliers
                </Link>
              </li>
            )}
            {warn.itemsShortHsn.length > 0 && (
              <li data-warn-short-hsn>
                <strong>{warn.itemsShortHsn.length}</strong> {warn.itemsShortHsn.length === 1 ? "product has" : "products have"} an HSN code shorter than the{" "}
                {warn.hsnDigits} digits needed at your turnover: {warn.itemsShortHsn.slice(0, 8).map((p) => p.name).join(", ")}
                {warn.itemsShortHsn.length > 8 ? " and more" : ""}.{" "}
                <Link className="text-primary hover:underline" href="/settings?tab=items">
                  Edit products
                </Link>
              </li>
            )}
            {warn.ewayPending.length > 0 && (
              <li data-warn-eway>
                <strong>{warn.ewayPending.length}</strong> {warn.ewayPending.length === 1 ? "sale of goods is" : "sales of goods are"} over ₹50,000 with no e-way bill
                number: {warn.ewayPending.slice(0, 8).map((d) => d.no).join(", ")}
                {warn.ewayPending.length > 8 ? " and more" : ""}. Generate the e-way bill before the goods move, then add its number to the sale.
              </li>
            )}
            {warn.salesWithoutInvoiceNo > 0 && (
              <li>
                <strong>{warn.salesWithoutInvoiceNo}</strong> {warn.salesWithoutInvoiceNo === 1 ? "sale in this period has" : "sales in this period have"} no tax invoice number.
              </li>
            )}
          </ul>
        </Panel>
      )}

      <Panel title="In this period">
        <ul className="grid gap-1 text-sm text-muted-foreground sm:grid-cols-2">
          <li>Sales: {data.sales.length}</li>
          <li>Credit notes (returns from clients): {data.creditNotes.length}</li>
          <li>Purchases: {data.purchases.length}</li>
          <li>Debit notes (returns to suppliers): {data.debitNotes.length}</li>
          <li>Expenses with GST: {data.expenses.length}</li>
        </ul>
      </Panel>
    </div>
  );
}
