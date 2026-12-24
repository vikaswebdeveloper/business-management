import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { fresh } from "@/lib/request";
import { sellerOf } from "@/lib/branches";
import { branchById } from "@/lib/branches-server";
import { getBusiness } from "@/lib/queries";
import { fmtDate } from "@/lib/dates";
import { ORDER_KINDS, statusLabel, type OrderKind } from "@/lib/orders";
import { PrintShell } from "@/components/print/print-shell";
import { TaxSheet, sheetLine, sheetTotals } from "@/components/print/tax-sheet";

/** Printed quotation or purchase order: the same layout as an invoice, but titled as an offer or order, not a tax invoice. */
export async function OrderPrint({ kind, params }: { kind: OrderKind; params: Promise<{ id: string }> }) {
  await fresh();
  const { id } = await params;
  await requireUser();
  const n = Number.parseInt(id, 10);
  if (!Number.isFinite(n)) notFound();
  const k = ORDER_KINDS[kind];
  const [doc, mainBusiness] = await Promise.all([
    db.order.findFirst({ where: { id: n, kind }, include: { party: true, lines: { include: { item: true }, orderBy: { id: "asc" } } } }),
    getBusiness(),
  ]);
  if (!doc) notFound();
  const business = sellerOf(mainBusiness, await branchById(doc.branchId));
  const totals = sheetTotals(doc);
  const chargesTax = totals.cgst + totals.sgst + totals.igst + totals.cess > 0;
  const closed = doc.status === "CANCELLED" || doc.status === "REJECTED";
  const title = `${k.label}${closed ? ` - ${statusLabel(doc.status)}` : ""}`;
  const note = [doc.terms ? `Terms and conditions: ${doc.terms}` : null, doc.note].filter(Boolean).join("\n\n") || null;
  return (
    <PrintShell toolbarTitle={`${k.label} - print or save as PDF`}>
      <TaxSheet
        business={business}
        title={title}
        meta={[
          [`${k.label} no.`, doc.orderNo],
          ["Date", fmtDate(doc.date)],
          ...(doc.validUntil ? ([["Valid until", fmtDate(doc.validUntil)]] as [string, string][]) : []),
          ...(doc.status !== "OPEN" && !closed ? ([["Status", statusLabel(doc.status)]] as [string, string][]) : []),
        ]}
        partyLabel={kind === "QUOTE" ? "Quotation for" : "Supplier"}
        party={doc.party}
        placeOfSupply={doc.placeOfSupply}
        lines={doc.lines.map(sheetLine)}
        totals={totals}
        chargesTax={chargesTax}
        showBank={kind === "QUOTE"}
        note={note}
        footer={kind === "QUOTE" ? business.invoiceFooter : null}
        leftSign={kind === "QUOTE" ? "Accepted by (client)" : "Accepted by (supplier)"}
        sellerState={kind === "PO" ? (doc.party.gstin && doc.party.gstin.length >= 2 ? doc.party.gstin.slice(0, 2) : doc.party.stateCode) : undefined}
      />
    </PrintShell>
  );
}
