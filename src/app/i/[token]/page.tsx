import { Suspense } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { rawDb } from "@/lib/db-raw";
import { scopeTo, withCancelled } from "@/lib/tenant";
import { fresh } from "@/lib/request";
import { verifyShareToken } from "@/lib/share-link";
import { SHARE_LINKS_KEY, shareLinksOn } from "@/lib/share-link-server";
import { businessFromSettings } from "@/lib/queries";
import { sellerOf } from "@/lib/branches";
import { IMAGE_KEYS, isImageDataUrl } from "@/lib/print-options";
import { fmtDate } from "@/lib/dates";
import { PrintShell } from "@/components/print/print-shell";
import { TaxSheet, sheetLine, sheetTotals } from "@/components/print/tax-sheet";

// A read-only copy of one sale, opened from a link sent on WhatsApp (src/lib/share-link.ts). No login: the signed
// token names the business and the sale. Nothing else of the business is reachable from here.
export const metadata: Metadata = { title: "Invoice", robots: { index: false, follow: false } };

export default function Page({ params }: PageProps<"/i/[token]">) {
  return (
    <Suspense fallback={<div className="p-6 text-sm">Loading…</div>}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: { params: Promise<{ token: string }> }) {
  await fresh();
  const { token } = await params;
  const ref = verifyShareToken(token);
  if (!ref) notFound();
  const company = await rawDb.business.findUnique({ where: { id: ref.businessId }, select: { active: true } });
  if (!company?.active) notFound();
  // every read below is limited to that one business, like a logged-in request (src/lib/tenant.ts); read only
  const db = scopeTo(rawDb, async () => ref.businessId, async () => false);
  const [settings, doc] = await Promise.all([
    db.setting.findMany(),
    // a cancelled invoice still opens, clearly marked, so the client is not left wondering
    db.outgoing.findFirst({ where: withCancelled({ id: ref.outgoingId }), include: { party: true, lines: { include: { item: true }, orderBy: { id: "asc" } } } }),
  ]);
  if (!doc) notFound();
  const linkSetting = settings.find((s) => s.key === SHARE_LINKS_KEY);
  if (!shareLinksOn(linkSetting?.value)) notFound();
  const branch = doc.branchId ? await db.branch.findFirst({ where: { id: doc.branchId } }) : null;
  const mainBusiness = businessFromSettings(settings.filter((s) => !(IMAGE_KEYS as readonly string[]).includes(s.key)));
  const image = (k: string) => {
    const v = settings.find((s) => s.key === k)?.value;
    return isImageDataUrl(v) ? v! : null;
  };
  const business = sellerOf(mainBusiness, branch);
  const chargesTax = business.gstScheme === "REGULAR";
  const title = `${chargesTax ? "Tax invoice" : "Bill of supply"}${doc.cancelled ? " - Cancelled" : ""}`;
  const zeroKind: "export" | "sez" | null = doc.party.gstType === "OVERSEAS" ? "export" : doc.party.gstType === "SEZ" ? "sez" : null;
  const zeroRated =
    chargesTax && (zeroKind || doc.lut)
      ? { kind: zeroKind ?? "export", lut: doc.lut, lutNumber: business.lutNumber, lutValidUpto: business.lutValidUpto ? fmtDate(new Date(business.lutValidUpto)) : "" }
      : null;
  return (
    <PrintShell toolbarTitle={`${title} from ${business.businessName}`}>
      {doc.cancelled && (
        <p role="status" className="mx-auto mb-3 max-w-[210mm] rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-700 print:hidden" data-cancelled>
          This invoice has been cancelled and is no longer payable.
        </p>
      )}
      <TaxSheet
        business={business}
        title={title}
        meta={[
          ["Invoice no.", doc.invoiceNo ?? doc.challanNo ?? `#${doc.id}`],
          ["Date", fmtDate(doc.date)],
          ...(doc.challanNo && doc.invoiceNo ? ([["Challan no.", doc.challanNo]] as [string, string][]) : []),
          ...(doc.truckNo ? ([["Vehicle", doc.truckNo]] as [string, string][]) : []),
          ...(doc.cancelled ? ([["Cancelled", doc.cancelledAt ? fmtDate(doc.cancelledAt) : "Yes"]] as [string, string][]) : []),
        ]}
        partyLabel="Bill to"
        party={doc.party}
        placeOfSupply={doc.placeOfSupply}
        reverseCharge={doc.reverseCharge}
        lines={doc.lines.map(sheetLine)}
        totals={sheetTotals(doc)}
        chargesTax={chargesTax}
        showBank={!doc.cancelled}
        einvoice={{ irn: doc.irn, ackNo: doc.ackNo, ackDate: doc.ackDate ? fmtDate(doc.ackDate) : null, ewayBillNo: doc.ewayBillNo }}
        note={doc.note}
        footer={business.invoiceFooter}
        leftSign="Receiver's signature"
        zeroRated={zeroRated}
        extra={Number(doc.tcs) > 0 ? [{ label: `TCS @ ${Number(doc.tcsRate)}%`, amount: Number(doc.tcs) }] : undefined}
        images={{ logo: image("logo"), signature: image("signature") }}
        terms={business.invoiceTerms}
        signatory={business.signatoryName}
        upi={
          business.upiId && !doc.cancelled && Number(doc.amount) > 0
            ? { id: business.upiId, name: business.upiName || business.legalName || business.businessName, note: doc.invoiceNo ?? doc.challanNo }
            : null
        }
      />
    </PrintShell>
  );
}
