import { Suspense } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { fresh } from "@/lib/request";
import { sellerOf } from "@/lib/branches";
import { branchById } from "@/lib/branches-server";
import { getBusiness, num } from "@/lib/queries";
import { fmtDate } from "@/lib/dates";
import { getPrintImages } from "@/lib/print-assets";
import { parsePaper } from "@/lib/print-options";
import { PrintShell } from "@/components/print/print-shell";
import { TaxSheet, sheetLine, sheetTotals } from "@/components/print/tax-sheet";

export const metadata: Metadata = { title: "Purchase bill" };

export default function Page({ params, searchParams }: PageProps<"/print/incoming/[id]">) {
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
    db.incoming.findUnique({
      where: { id: n },
      include: {
        party: true,
        type: true,
        lines: { include: { item: true }, orderBy: { id: "asc" } },
      },
    }),
    getBusiness(),
  ]);
  if (!doc) notFound();
  // a document of an extra GSTIN (src/lib/branches.ts) shows that GSTIN, its state and address as the seller
  const business = sellerOf(mainBusiness, await branchById(doc.branchId));
  const totals = sheetTotals(doc);
  const chargesTax = totals.cgst + totals.sgst + totals.igst + totals.cess > 0;
  const paper = parsePaper(sp.paper, business.printPaper);
  return (
    <PrintShell toolbarTitle="Purchase bill - print or save as PDF" paper={paper} choices={{ path: `/print/incoming/${doc.id}`, paper }}>
      <TaxSheet
        paper={paper}
        images={images}
        business={business}
        title="Purchase bill"
        meta={[
          ["Supplier's bill no.", doc.billNo ?? `#${doc.id}`],
          ["Date", fmtDate(doc.date)],
          ["Type", doc.type?.name ?? "-"],
          ...(doc.truckNo ? ([["Vehicle", doc.truckNo]] as [string, string][]) : []),
          ["Input tax credit", doc.itcEligible ? "Claimed" : "Not claimed"],
          ...(doc.billOfEntryNo
            ? ([
                ["Bill of entry", `${doc.billOfEntryNo}${doc.billOfEntryDate ? `, ${fmtDate(doc.billOfEntryDate)}` : ""}`],
                ...(doc.portCode ? ([["Port code", doc.portCode]] as [string, string][]) : []),
              ] as [string, string][])
            : []),
        ]}
        partyLabel="Supplier"
        party={doc.party}
        placeOfSupply={doc.placeOfSupply}
        reverseCharge={doc.reverseCharge}
        lines={doc.lines.map(sheetLine)}
        totals={totals}
        freight={num(doc.freight)}
        chargesTax={chargesTax}
        extra={num(doc.tds) > 0 ? [{ label: "Less: TDS deducted", amount: -num(doc.tds) }] : undefined}
        note={doc.note}
        leftSign="Received by"
        sellerState={doc.party.gstin && doc.party.gstin.length >= 2 ? doc.party.gstin.slice(0, 2) : doc.party.stateCode}
      />
    </PrintShell>
  );
}
