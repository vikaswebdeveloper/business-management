import { Suspense } from "react";
import type { Metadata } from "next";
import { Download } from "lucide-react";
import { requireOwner } from "@/lib/auth";
import { fresh } from "@/lib/request";
import { PageHeader, Panel } from "@/components/layout/page";
import { SectionTabs } from "@/components/layout/section-tabs";
import { Loading } from "@/components/layout/loading";
import { ImportPanel } from "./import-panel";

export const metadata: Metadata = { title: "Import and export" };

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
  return (
    <>
      <SectionTabs section="settings" active="/settings/import" />
      <PageHeader title="Import and export" description="Bring your items, clients and suppliers in from Excel, or download everything you have entered." />
      <div className="grid gap-5">
        <Panel title="Import items from Excel" description="Products and services with HSN, GST rate, prices and opening stock.">
          <ImportPanel kind="items" />
        </Panel>
        <Panel title="Import clients and suppliers from Excel" description="With GSTIN, state, phone and opening balance. The GSTIN fills in the state by itself.">
          <ImportPanel kind="parties" />
        </Panel>
        <Panel title="Download all my data" description="Every item, client, supplier, sale, purchase, return, payment, expense and account of this business in one Excel file, a sheet for each.">
          <a
            href="/export/all"
            download
            data-export-all
            className="inline-flex h-9 w-fit items-center gap-1.5 rounded-lg border bg-card px-3 text-sm font-medium hover:bg-muted"
          >
            <Download className="size-4" /> Download all data (Excel)
          </a>
          <p className="mt-2 text-xs text-muted-foreground">Keep a copy as a backup, or give it to your accountant. Logins and passwords are never included.</p>
        </Panel>
      </div>
    </>
  );
}
