import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { requireOwner } from "@/lib/auth";
import { fresh } from "@/lib/request";
import { getBusiness } from "@/lib/queries";
import { getPrintImages } from "@/lib/print-assets";
import { PageHeader, Panel } from "@/components/layout/page";
import { SectionTabs } from "@/components/layout/section-tabs";
import { Loading } from "@/components/layout/loading";
import { ImageUpload, PrintSettingsForm } from "./printing-form";

export const metadata: Metadata = { title: "Printing" };

export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  await fresh();
  await requireOwner();
  const [b, images] = await Promise.all([getBusiness(), getPrintImages()]);
  return (
    <div data-print-settings>
      <SectionTabs section="settings" active="/settings/printing" />
      <PageHeader
        title="Printing"
        description="How tax invoices, bills of supply and credit or debit notes look on paper: logo, terms, signature, paper size and UPI payment."
      />
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Panel title="Logo" description="Printed at the top left of invoices and statements. PNG, JPEG or WebP, up to 200 KB.">
          <ImageUpload kind="logo" current={images.logo} />
        </Panel>
        <Panel title="Signature" description="Printed above Authorised signatory. PNG, JPEG or WebP, up to 100 KB. Optional.">
          <ImageUpload kind="signature" current={images.signature} />
        </Panel>
      </div>
      <Panel
        className="mt-5"
        title="Invoice details"
        description="Bank details and the footer line are in Settings, Business. Bank details print on sale invoices."
      >
        <PrintSettingsForm
          values={{
            invoiceTerms: b.invoiceTerms,
            signatoryName: b.signatoryName,
            printPaper: b.printPaper,
            upiId: b.upiId,
            upiName: b.upiName || b.legalName || b.businessName,
          }}
        />
        <p className="mt-4 text-xs text-muted-foreground">
          Bank: {[b.bankName, b.bankAccount && `A/c ${b.bankAccount}`, b.bankIfsc && `IFSC ${b.bankIfsc}`].filter(Boolean).join(", ") || "not added yet"}.{" "}
          <Link href="/settings" className="text-primary underline-offset-2 hover:underline">
            Edit in Business
          </Link>
        </p>
      </Panel>
    </div>
  );
}
