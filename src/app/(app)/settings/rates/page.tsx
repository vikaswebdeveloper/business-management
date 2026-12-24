import { Suspense } from "react";
import type { Metadata } from "next";
import { Trash2 } from "lucide-react";
import { db } from "@/lib/db";
import { requireOwner } from "@/lib/auth";
import { fresh } from "@/lib/request";
import { fmtDate, toISODate, todayDate } from "@/lib/dates";
import { GST_RATES } from "@/lib/gst";
import { deleteItemRate, saveItemRate } from "@/app/branch-actions";
import { PageHeader, Panel, EmptyRow, TableWrap } from "@/components/layout/page";
import { SectionTabs } from "@/components/layout/section-tabs";
import { Loading } from "@/components/layout/loading";
import { EntryDialog } from "@/components/forms/entry-dialog";
import { DateField, Field, TextField } from "@/components/forms/fields";
import { FancySelect } from "@/components/forms/fancy-select";
import { ActionButton } from "@/components/forms/gstin-controls";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata: Metadata = { title: "GST rate history" };

export default function Page({ searchParams }: PageProps<"/settings/rates">) {
  return (
    <Suspense fallback={<Loading />}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

async function Content({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await fresh();
  await searchParams;
  await requireOwner();
  const [items, rates] = await Promise.all([
    db.item.findMany({ where: { active: true }, select: { id: true, name: true, gstRate: true }, orderBy: { name: "asc" } }),
    db.itemRate.findMany({ orderBy: [{ fromDate: "desc" }], include: { item: { select: { name: true, gstRate: true } } } }),
  ]);
  const today = toISODate(todayDate());

  return (
    <div data-item-rates>
      <SectionTabs section="settings" active="/settings/rates" />
      <PageHeader
        title="GST rate history"
        description="When the government changes the GST rate of a product, add the new rate with the date it starts. Entries dated before it keep the old rate; entries from that date use the new one. With no dated rate, the rate in the item master applies."
      >
        <EntryDialog title="Rate change" triggerLabel="Rate change" action={saveItemRate}>
          <Field label="Item" required full>
            <FancySelect name="itemId" ariaLabel="Item" required options={items.map((i) => ({ value: String(i.id), label: `${i.name} (now ${Number(i.gstRate)}%)` }))} />
          </Field>
          <DateField name="fromDate" label="Starts from" defaultValue={today} />
          <Field label="GST rate" required>
            <FancySelect name="gstRate" ariaLabel="GST rate" defaultValue="18" options={GST_RATES.map((r) => ({ value: String(r), label: `${r}%` }))} />
          </Field>
          <TextField name="cessRate" label="Cess (%)" type="number" step="0.01" defaultValue="0" />
          <TextField name="cessPerUnit" label="Cess per unit (₹)" type="number" step="0.01" defaultValue="0" />
        </EntryDialog>
      </PageHeader>
      <Panel contentClassName="px-0 md:px-2 lg:px-4">
        <TableWrap>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Item</TableHead>
                <TableHead>Starts from</TableHead>
                <TableHead className="text-right">GST</TableHead>
                <TableHead className="text-right">Cess</TableHead>
                <TableHead className="text-right">Cess per unit</TableHead>
                <TableHead className="w-16" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rates.length === 0 && <EmptyRow cols={6} text="No rate changes added. Every entry uses the rate in the item master." />}
              {rates.map((r) => (
                <TableRow key={r.id} data-rate-row>
                  <TableCell className="font-medium">{r.item.name}</TableCell>
                  <TableCell>{fmtDate(r.fromDate)}</TableCell>
                  <TableCell className="text-right tabular-nums">{Number(r.gstRate)}%</TableCell>
                  <TableCell className="text-right tabular-nums">{Number(r.cessRate) ? `${Number(r.cessRate)}%` : "-"}</TableCell>
                  <TableCell className="text-right tabular-nums">{Number(r.cessPerUnit) ? `₹${Number(r.cessPerUnit)}` : "-"}</TableCell>
                  <TableCell>
                    <ActionButton action={deleteItemRate.bind(null, r.id)} label="Remove" confirm="Remove this rate change? Entries already saved keep their tax." danger>
                      <Trash2 />
                    </ActionButton>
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
