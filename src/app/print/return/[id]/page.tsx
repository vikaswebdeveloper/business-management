import { Suspense } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { fresh } from "@/lib/request";
import { getBusiness } from "@/lib/queries";
import { fmtDate } from "@/lib/dates";
import { PrintShell } from "@/components/print/print-shell";
import { TaxSheet, sheetLine, sheetTotals } from "@/components/print/tax-sheet";

export const metadata: Metadata = { title: "Credit or debit note" };

export default function Page({ params }: PageProps<"/print/return/[id]">) {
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
    db.returnDoc.findUnique({ where: { id: n }, include: { party: true, lines: { include: { item: true }, orderBy: { id: "asc" } } } }),
    getBusiness(),
  ]);
  if (!doc) notFound();
  const fromClient = doc.direction === "FROM_CLIENT";
  // goods back from a client: credit note to the client. Goods back to a supplier: debit note to the supplier.
  const title = fromClient ? "Credit note" : "Debit note";
  const totals = sheetTotals(doc);
  const chargesTax = totals.cgst + totals.sgst + totals.igst + totals.cess > 0;
  return (
    <PrintShell toolbarTitle={`${title} - print or save as PDF`}>
      <TaxSheet
        business={business}
        title={title}
        meta={[
          ["Note no.", doc.noteNo ?? `#${doc.id}`],
          ["Date", fmtDate(doc.date)],
          [fromClient ? "Against invoice" : "Against bill", doc.reference ?? "-"],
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
      />
    </PrintShell>
  );
}
