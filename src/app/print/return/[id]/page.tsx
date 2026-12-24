import { Suspense } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { withCancelled } from "@/lib/tenant";
import { noteReasonLabel } from "@/lib/gst-math";
import { requireUser } from "@/lib/auth";
import { fresh } from "@/lib/request";
import { sellerOf } from "@/lib/branches";
import { branchById } from "@/lib/branches-server";
import { getBusiness } from "@/lib/queries";
import { fmtDate } from "@/lib/dates";
import { getPrintImages } from "@/lib/print-assets";
import { COPY_LABELS, parseCopies, parsePaper } from "@/lib/print-options";
import { PrintShell } from "@/components/print/print-shell";
import { CopyPages, TaxSheet, sheetLine, sheetTotals } from "@/components/print/tax-sheet";

export const metadata: Metadata = { title: "Credit or debit note" };

export default function Page({ params, searchParams }: PageProps<"/print/return/[id]">) {
  return (
    <Suspense fallback={<div className="p-6 text-sm">Loading…</div>}>
      <Content params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Content({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await fresh();
  // who may see it first: nothing of the business loads before the login is checked
  await requireUser();
  const [{ id }, sp, images] = await Promise.all([params, searchParams, getPrintImages()]);
  const n = Number.parseInt(id, 10);
  if (!Number.isFinite(n)) notFound();
  const [doc, mainBusiness] = await Promise.all([
    db.returnDoc.findUnique({
      where: { id: n },
      include: {
        party: true,
        lines: { include: { item: true }, orderBy: { id: "asc" } },
      },
    }),
    getBusiness(),
  ]);
  if (!doc) notFound();
  // a document of an extra GSTIN (src/lib/branches.ts) shows that GSTIN, its state and address as the seller
  const business = sellerOf(mainBusiness, await branchById(doc.branchId));
  const fromClient = doc.direction === "FROM_CLIENT";
  // the invoice or purchase bill the note is against (an invoice may have been cancelled since)
  const original = doc.originalOutgoingId
    ? await db.outgoing
        .findFirst({
          where: withCancelled({ id: doc.originalOutgoingId }),
          select: { invoiceNo: true, challanNo: true, id: true, date: true },
        })
        .then((o) => (o ? { no: o.invoiceNo || o.challanNo || `#${o.id}`, date: o.date } : null))
    : doc.originalIncomingId
      ? await db.incoming
          .findFirst({
            where: { id: doc.originalIncomingId },
            select: { billNo: true, id: true, date: true },
          })
          .then((o) => (o ? { no: o.billNo || `#${o.id}`, date: o.date } : null))
      : null;
  const reason = noteReasonLabel(doc.reasonCode);
  // goods back from a client: credit note to the client. Goods back to a supplier: debit note to the supplier.
  const title = fromClient ? "Credit note" : "Debit note";
  const totals = sheetTotals(doc);
  const chargesTax = totals.cgst + totals.sgst + totals.igst + totals.cess > 0;
  const paper = parsePaper(sp.paper, business.printPaper);
  const copies = parseCopies(sp.copies);
  return (
    <PrintShell toolbarTitle={`${title} - print or save as PDF`} paper={paper} choices={{ path: `/print/return/${doc.id}`, paper, copies }}>
      <CopyPages labels={COPY_LABELS.slice(0, copies)}>
        {(copyLabel) => (
          <TaxSheet
            paper={paper}
            copyLabel={copyLabel}
            images={images}
            terms={business.invoiceTerms}
            signatory={business.signatoryName}
            business={business}
            title={title}
            meta={[
              ["Note no.", doc.noteNo ?? `#${doc.id}`],
              ["Date", fmtDate(doc.date)],
              [fromClient ? "Against invoice" : "Against bill", original ? original.no : (doc.reference ?? "-")],
              ...(original ? ([[fromClient ? "Invoice date" : "Bill date", fmtDate(original.date)]] as [string, string][]) : []),
              ...(reason ? ([["Reason code", reason]] as [string, string][]) : []),
              ...(doc.reason ? ([["Reason", doc.reason]] as [string, string][]) : []),
            ]}
            partyLabel={fromClient ? "Client" : "Supplier"}
            party={doc.party}
            placeOfSupply={doc.placeOfSupply}
            lines={doc.lines.map(sheetLine)}
            totals={totals}
            chargesTax={chargesTax}
            note={doc.note}
            footer={business.invoiceFooter}
            leftSign={fromClient ? "Client's signature" : "Supplier's signature"}
            sellerState={fromClient ? undefined : doc.party.gstin && doc.party.gstin.length >= 2 ? doc.party.gstin.slice(0, 2) : doc.party.stateCode}
          />
        )}
      </CopyPages>
    </PrintShell>
  );
}
