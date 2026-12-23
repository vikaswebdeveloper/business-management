import { Suspense } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { fresh } from "@/lib/request";
import { getBusiness, num } from "@/lib/queries";
import { fmtDate } from "@/lib/dates";
import { PrintShell } from "@/components/print/print-shell";
import { TaxSheet, sheetLine, sheetTotals } from "@/components/print/tax-sheet";

export const metadata: Metadata = { title: "Purchase bill" };

export default function Page({ params }: PageProps<"/print/incoming/[id]">) {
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
    db.incoming.findUnique({ where: { id: n }, include: { party: true, type: true, lines: { include: { item: true }, orderBy: { id: "asc" } } } }),
    getBusiness(),
  ]);
  if (!doc) notFound();
  const totals = sheetTotals(doc);
  const chargesTax = totals.cgst + totals.sgst + totals.igst + totals.cess > 0;
  return (
    <PrintShell toolbarTitle="Purchase bill - print or save as PDF">
      <TaxSheet
        business={business}
        title="Purchase bill"
        meta={[
          ["Supplier's bill no.", doc.billNo ?? `#${doc.id}`],
          ["Date", fmtDate(doc.date)],
          ["Type", doc.type?.name ?? "-"],
          ...(doc.truckNo ? ([["Vehicle", doc.truckNo]] as [string, string][]) : []),
          ["Input tax credit", doc.itcEligible ? "Claimed" : "Not claimed"],
        ]}
        partyLabel="Supplier"
        party={doc.party}
        placeOfSupply={doc.placeOfSupply}
        reverseCharge={doc.reverseCharge}
        lines={doc.lines.map(sheetLine)}
        totals={totals}
        freight={num(doc.freight)}
        chargesTax={chargesTax}
        note={doc.note}
        leftSign="Received by"
      />
    </PrintShell>
  );
}
