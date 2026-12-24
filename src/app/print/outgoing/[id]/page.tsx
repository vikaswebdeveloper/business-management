import { Suspense } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { withCancelled } from "@/lib/tenant";
import { requireUser } from "@/lib/auth";
import { fresh } from "@/lib/request";
import { sellerOf } from "@/lib/branches";
import { branchById } from "@/lib/branches-server";
import { getBusiness } from "@/lib/queries";
import { fmtDate } from "@/lib/dates";
import { getPrintImages } from "@/lib/print-assets";
import { COPY_LABELS, parseCopies, parsePaper } from "@/lib/print-options";
import { PrintShell } from "@/components/print/print-shell";
import { ShareInvoiceButton } from "@/components/share/share-invoice";
import { SHARE_LINKS_KEY, saleShareText, shareLinksOn } from "@/lib/share-link-server";
import { CopyPages, TaxSheet, sheetLine, sheetTotals } from "@/components/print/tax-sheet";

export const metadata: Metadata = { title: "Tax invoice" };

export default function Page({ params, searchParams }: PageProps<"/print/outgoing/[id]">) {
  return (
    <Suspense fallback={<div className="p-6 text-sm">Loading…</div>}>
      <Content params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Content({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await fresh();
  // who may see it first: nothing of the business loads before the login is checked
  const user = await requireUser();
  const [{ id }, sp, images] = await Promise.all([params, searchParams, getPrintImages()]);
  const n = Number.parseInt(id, 10);
  if (!Number.isFinite(n)) notFound();
  const [doc, mainBusiness, linkSetting] = await Promise.all([
    // a cancelled invoice can still be printed, clearly marked
    db.outgoing.findFirst({
      where: withCancelled({ id: n }),
      include: {
        party: true,
        type: true,
        lines: { include: { item: true }, orderBy: { id: "asc" } },
      },
    }),
    getBusiness(),
    db.setting.findFirst({ where: { key: SHARE_LINKS_KEY } }),
  ]);
  if (!doc) notFound();
  // a document of an extra GSTIN (src/lib/branches.ts) shows that GSTIN, its state and address as the seller
  const business = sellerOf(mainBusiness, await branchById(doc.branchId));
  const totals = sheetTotals(doc);
  // a regular dealer issues a tax invoice; a composition or unregistered business issues a bill of supply
  const chargesTax = business.gstScheme === "REGULAR";
  const title = `${chargesTax ? "Tax invoice" : "Bill of supply"}${doc.cancelled ? " - Cancelled" : ""}`;
  const zeroKind: "export" | "sez" | null = doc.party.gstType === "OVERSEAS" ? "export" : doc.party.gstType === "SEZ" ? "sez" : null;
  const zeroRated =
    chargesTax && (zeroKind || doc.lut)
      ? {
          kind: zeroKind ?? "export",
          lut: doc.lut,
          lutNumber: business.lutNumber,
          lutValidUpto: business.lutValidUpto ? fmtDate(new Date(business.lutValidUpto)) : "",
        }
      : null;
  const paper = parsePaper(sp.paper, business.printPaper);
  const copies = parseCopies(sp.copies);
  // a client can pay a live invoice by UPI (Settings, Printing)
  const upi =
    business.upiId && !doc.cancelled && Number(doc.amount) > 0
      ? {
          id: business.upiId,
          name: business.upiName || business.legalName || business.businessName,
          note: doc.invoiceNo ?? doc.challanNo,
        }
      : null;
  return (
    <PrintShell toolbarTitle={`${title} - print or save as PDF`} paper={paper} choices={{ path: `/print/outgoing/${doc.id}`, paper, copies }}>
      {/* sending the invoice to the client: not part of the printed page */}
      {!doc.cancelled && user.business && (
        <div className="mb-3 flex justify-end print:hidden">
          <ShareInvoiceButton
            phone={doc.party.phone}
            text={saleShareText(doc, { id: user.business.id, name: mainBusiness.businessName, linksOn: shareLinksOn(linkSetting?.value) })}
          />
        </div>
      )}
      <CopyPages labels={COPY_LABELS.slice(0, copies)}>
        {(copyLabel) => (
          <TaxSheet
            paper={paper}
            copyLabel={copyLabel}
            images={images}
            terms={business.invoiceTerms}
            signatory={business.signatoryName}
            upi={upi}
            business={business}
            title={title}
            meta={[
              ["Invoice no.", doc.invoiceNo ?? doc.challanNo ?? `#${doc.id}`],
              ["Date", fmtDate(doc.date)],
              ...(doc.challanNo && doc.invoiceNo ? ([["Challan no.", doc.challanNo]] as [string, string][]) : []),
              ...(doc.truckNo ? ([["Vehicle", doc.truckNo]] as [string, string][]) : []),
              ...(doc.status === "PENDING" && !doc.cancelled ? ([["Status", "Pending"]] as [string, string][]) : []),
              ...(doc.cancelled
                ? ([["Cancelled", `${doc.cancelledAt ? fmtDate(doc.cancelledAt) : ""}${doc.cancelReason ? ` · ${doc.cancelReason}` : ""}`]] as [
                    string,
                    string,
                  ][])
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
            einvoice={{
              irn: doc.irn,
              ackNo: doc.ackNo,
              ackDate: doc.ackDate ? fmtDate(doc.ackDate) : null,
              ewayBillNo: doc.ewayBillNo,
            }}
            note={doc.note}
            footer={business.invoiceFooter}
            leftSign="Receiver's signature"
            zeroRated={zeroRated}
            extra={
              Number(doc.tcs) > 0
                ? [
                    {
                      label: `TCS @ ${Number(doc.tcsRate)}%`,
                      amount: Number(doc.tcs),
                    },
                  ]
                : undefined
            }
          />
        )}
      </CopyPages>
    </PrintShell>
  );
}
