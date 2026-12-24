import { Suspense } from "react";
import type { Metadata } from "next";
import { requireOwner } from "@/lib/auth";
import { fresh } from "@/lib/request";
import { getBusiness } from "@/lib/queries";
import { stateName } from "@/lib/gst";
import { allBranches } from "@/lib/branches-server";
import { saveBranch, setBranchActive } from "@/app/branch-actions";
import { PageHeader, Panel, EmptyRow, TableWrap } from "@/components/layout/page";
import { SectionTabs } from "@/components/layout/section-tabs";
import { Loading } from "@/components/layout/loading";
import { EntryDialog } from "@/components/forms/entry-dialog";
import { TextField } from "@/components/forms/fields";
import { EditLink } from "@/components/forms/row-actions";
import { ActionButton } from "@/components/forms/gstin-controls";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "GSTINs" };

export default function Page({ searchParams }: PageProps<"/settings/branches">) {
  return (
    <Suspense fallback={<Loading />}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

type Row = Awaited<ReturnType<typeof allBranches>>[number];

function BranchFields({ row }: { row?: Row }) {
  return (
    <>
      <TextField name="name" label="Name (branch or place)" required defaultValue={row?.name} />
      <TextField name="gstin" label="GSTIN" required defaultValue={row?.gstin} placeholder="27AAAAA0000A1Z5" />
      <TextField name="invoicePrefix" label="Invoice prefix" defaultValue={row?.invoicePrefix} hint="Its own invoice series, e.g. MUM gives MUM/26-27/0001. Leave empty for B + state code." />
      <TextField name="pincode" label="PIN code" defaultValue={row?.pincode} inputMode="numeric" />
      <TextField name="city" label="City" defaultValue={row?.city} />
      <TextField name="address" label="Address" defaultValue={row?.address} full />
    </>
  );
}

async function Content({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await fresh();
  const sp = await searchParams;
  await requireOwner();
  const [business, rows] = await Promise.all([getBusiness(), allBranches()]);
  const editId = typeof sp.edit === "string" ? Number.parseInt(sp.edit, 10) : NaN;
  const editRow = rows.find((r) => r.id === editId);

  return (
    <div data-branches>
      <SectionTabs section="settings" active="/settings/branches" />
      <PageHeader
        title="GSTINs"
        description="A business with a registration in more than one state (or a second registration in the same state) files GST returns for each GSTIN. Pick the GSTIN on each entry; returns, invoice numbers and prints follow it."
      >
        {business.gstin ? (
          <EntryDialog title="Add GSTIN" triggerLabel="GSTIN" action={saveBranch}>
            <BranchFields />
          </EntryDialog>
        ) : null}
      </PageHeader>
      {editRow && (
        <EntryDialog key={editRow.id} edit id={editRow.id} title="Edit GSTIN" action={saveBranch}>
          <BranchFields row={editRow} />
        </EntryDialog>
      )}
      <Panel className="mb-5" title="Main GSTIN" description="From Settings, Business. Entries without a GSTIN picked belong to it.">
        <p className="font-mono text-sm" data-main-gstin>
          {business.gstin || <span className="font-sans text-muted-foreground">Not registered yet: add the GSTIN in Settings, Business first.</span>}
          {business.gstin ? <span className="ml-2 font-sans text-muted-foreground">{stateName(business.gstState)}</span> : null}
        </p>
      </Panel>
      <Panel title="Other GSTINs" contentClassName="px-0 md:px-2 lg:px-4">
        <TableWrap>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>GSTIN</TableHead>
                <TableHead>State</TableHead>
                <TableHead>Invoice prefix</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="w-32" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 && <EmptyRow cols={6} text="No other GSTINs. Most businesses have only one." />}
              {rows.map((r) => (
                <TableRow key={r.id} className={cn(!r.active && "opacity-60")} data-branch-row>
                  <TableCell className="font-medium">{r.name}</TableCell>
                  <TableCell className="font-mono text-xs">{r.gstin}</TableCell>
                  <TableCell>{stateName(r.stateCode)}</TableCell>
                  <TableCell className="font-mono text-xs">{r.invoicePrefix}</TableCell>
                  <TableCell>{r.active ? <Badge variant="outline">Active</Badge> : <Badge variant="secondary">Stopped</Badge>}</TableCell>
                  <TableCell>
                    <div className="flex items-center justify-end">
                      <EditLink href={`/settings/branches?edit=${r.id}`} />
                      <ActionButton action={setBranchActive.bind(null, r.id, !r.active)} label={r.active ? "Stop using" : "Use again"} />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableWrap>
      </Panel>
    </div>
  );
}
