import { Suspense } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { withCancelled } from "@/lib/tenant";
import { requireUser } from "@/lib/auth";
import { fresh } from "@/lib/request";
import { getBusiness } from "@/lib/queries";
import { fmtDate } from "@/lib/dates";
import { PrintShell } from "@/components/print/print-shell";
import { TaxSheet, sheetLine, sheetTotals } from "@/components/print/tax-sheet";

export const metadata: Metadata = { title: "Tax invoice" };

export default function Page({ params }: PageProps<"/print/outgoing/[id]">) {
  return (
    <Suspense fallback={<div className="p-6 text-sm">Loading…</div>}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: { params: Promise<{ id: string }> }) {
  await fresh();
  const { id } = await params;
  await requireUser();
  const n = Number.parseInt(id, 10);
  if (!Number.isFinite(n)) notFound();
  const [doc, business] = await Promise.all([
    // a cancelled invoice can still be printed, clearly marked
    db.outgoing.findFirst({ where: withCancelled({ id: n }), include: { party: true, type: true, lines: { include: { item: true }, orderBy: { id: "asc" } } } }),
    getBusiness(),
  ]);
  if (!doc) notFound();
  const totals = sheetTotals(doc);
  // a regular dealer issues a tax invoice; a composition or unregistered business issues a bill of supply
  const chargesTax = business.gstScheme === "REGULAR";
  const title = `${chargesTax ? "Tax invoice" : "Bill of supply"}${doc.cancelled ? " - Cancelled" : ""}`;
  return (
    <PrintShell toolbarTitle={`${title} - print or save as PDF`}>
      <TaxSheet
        business={business}
        title={title}
        meta={[
          ["Invoice no.", doc.invoiceNo ?? doc.challanNo ?? `#${doc.id}`],
          ["Date", fmtDate(doc.date)],
          ...(doc.challanNo && doc.invoiceNo ? ([["Challan no.", doc.challanNo]] as [string, string][]) : []),
          ...(doc.truckNo ? ([["Vehicle", doc.truckNo]] as [string, string][]) : []),
          ...(doc.status === "PENDING" && !doc.cancelled ? ([["Status", "Pending"]] as [string, string][]) : []),
          ...(doc.cancelled
            ? ([["Cancelled", `${doc.cancelledAt ? fmtDate(doc.cancelledAt) : ""}${doc.cancelReason ? ` · ${doc.cancelReason}` : ""}`]] as [string, string][])
            : []),
        ]}
        partyLabel="Bill to"
        party={doc.party}
        placeOfSupply={doc.placeOfSupply}
        reverseCharge={doc.reverseCharge}
        lines={doc.lines.map(sheetLine)}
        totals={totals}
        chargesTax={chargesTax}
        showBank
        einvoice={{ irn: doc.irn, ackNo: doc.ackNo, ackDate: doc.ackDate ? fmtDate(doc.ackDate) : null, ewayBillNo: doc.ewayBillNo }}
        note={doc.note}
        footer={business.invoiceFooter}
        leftSign="Receiver's signature"
      />
    </PrintShell>
  );
}
