import { Suspense } from "react";
import type { Metadata } from "next";
import { AlertTriangle, Trash2 } from "lucide-react";
import { db } from "@/lib/db";
import { fmtDate, toISODate } from "@/lib/dates";
import { money2, qty } from "@/lib/money";
import { fyOf } from "@/lib/gst-math";
import { getBusiness } from "@/lib/queries";
import { gstinOptions } from "@/lib/branches";
import { activeBranches, selectedGstin } from "@/lib/branches-server";
import { loadJobWork } from "@/lib/job-work-server";
import { buildItc04, itc04Periods, outstanding } from "@/lib/job-work";
import { deleteJobWorkChallan, deleteJobWorkReceipt, saveJobWorkChallan, saveJobWorkReceipt } from "@/app/job-work-actions";
import { PageHeader, Panel, EmptyRow, TableWrap } from "@/components/layout/page";
import { Loading } from "@/components/layout/loading";
import { Segmented } from "@/components/layout/segmented";
import { EntryDialog } from "@/components/forms/entry-dialog";
import { DateField, Field, TextField, TextAreaField } from "@/components/forms/fields";
import { FancySelect } from "@/components/forms/fancy-select";
import { LineItems } from "@/components/forms/line-items";
import { ActionButton, GstinField } from "@/components/forms/gstin-controls";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { GstTabs, gstPage, one, type SP } from "../_parts/common";

export const metadata: Metadata = { title: "Job work (ITC-04)" };

export default function Page({ searchParams }: PageProps<"/gst/itc04">) {
  return (
    <Suspense fallback={<Loading />}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

async function Content({ searchParams }: { searchParams: Promise<SP> }) {
  const { sp, period, today, composition } = await gstPage(searchParams);
  const fy = /^\d{4}-\d{2}$/.test(one(sp, "fy") ?? "") ? one(sp, "fy")! : fyOf(today);
  const periods = itc04Periods(fy);
  const h = periods.find((p) => p.key === one(sp, "h")) ?? periods[2];
  const { sel } = await selectedGstin();
  const [{ challans, receipts }, parties, items, branches, business] = await Promise.all([
    loadJobWork(sel),
    db.party.findMany({ where: { active: true }, select: { id: true, name: true, type: true }, orderBy: { name: "asc" } }),
    db.item.findMany({ where: { active: true, isService: false }, select: { id: true, name: true, unit: true, purchaseRate: true }, orderBy: { name: "asc" } }),
    activeBranches(),
    getBusiness(),
  ]);
  const report = buildItc04(challans, receipts, h.from, h.to);
  const away = outstanding(challans, receipts, today);
  const overdue = away.filter((o) => o.overdue);
  const pendingByChallan = new Map<number, typeof away>();
  for (const o of away) pendingByChallan.set(o.challanId, [...(pendingByChallan.get(o.challanId) ?? []), o]);
  const gstins = gstinOptions(business.gstin, branches);
  const qs = (key: string) => new URLSearchParams({ fy, h: key }).toString();

  return (
    <div data-itc04>
      <PageHeader title="Job work (ITC-04)" description="Goods sent to job workers on a delivery challan and received back. They stay your stock: no sale, no tax, no balance. ITC-04 lists them for the GST portal.">
        <EntryDialog title="Send goods to job worker" triggerLabel="Job work challan" action={saveJobWorkChallan} wide>
          <DateField defaultValue={toISODate(today)} />
          <Field label="Job worker" required>
            <FancySelect name="partyId" ariaLabel="Job worker" required options={parties.map((p) => ({ value: String(p.id), label: `${p.name} (${p.type === "CLIENT" ? "client" : "supplier"})` }))} />
          </Field>
          <TextField name="challanNo" label="Challan no." hint="Leave empty to number it JW/26-27/0001" />
          <GstinField options={gstins} />
          <div className="sm:col-span-2">
            <LineItems items={items.map((i) => ({ id: i.id, name: i.name, unit: i.unit, defaultRate: Number(i.purchaseRate) }))} prefillRate lockRate={false} />
            <p className="mt-1 text-xs text-muted-foreground">Rate: the value of the goods per unit (for ITC-04), usually the purchase price.</p>
          </div>
          <TextAreaField name="note" label="Note (nature of job work)" />
        </EntryDialog>
      </PageHeader>
      <GstTabs active="/gst/itc04" period={period} composition={composition} />

      {overdue.length > 0 && (
        <Panel className="mb-5 border-amber-300 bg-amber-50 dark:bg-amber-950/30">
          <p className="flex items-start gap-2 text-sm" data-jw-overdue>
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
            {overdue.length} item{overdue.length === 1 ? "" : "s"} with job workers for more than a year. Inputs not back within 1 year count as supplied on the day they were sent: pay GST on them or bring them back.
          </p>
        </Panel>
      )}

      <Panel className="mb-5" title="With job workers now" description="Goods sent and not yet received back." contentClassName="px-0 md:px-2 lg:px-4">
        <TableWrap>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Challan</TableHead>
                <TableHead>Job worker</TableHead>
                <TableHead>Item</TableHead>
                <TableHead className="text-right">Sent</TableHead>
                <TableHead className="text-right">Back</TableHead>
                <TableHead className="text-right">Pending</TableHead>
                <TableHead className="text-right">Value</TableHead>
                <TableHead className="text-right">Days</TableHead>
                <TableHead className="w-40" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {away.length === 0 && <EmptyRow cols={9} text="Nothing is with a job worker." />}
              {away.map((o, i) => {
                const first = away.findIndex((x) => x.challanId === o.challanId) === i;
                const lines = pendingByChallan.get(o.challanId) ?? [];
                return (
                  <TableRow key={`${o.challanId}-${o.itemId}`} data-jw-pending>
                    <TableCell>
                      <div className="font-medium">{o.challanNo}</div>
                      <div className="text-xs text-muted-foreground">{fmtDate(o.date)}</div>
                    </TableCell>
                    <TableCell>{o.jobWorker}</TableCell>
                    <TableCell>{o.itemName}</TableCell>
                    <TableCell className="text-right tabular-nums">{qty(o.sent)}</TableCell>
                    <TableCell className="text-right tabular-nums">{qty(o.received)}</TableCell>
                    <TableCell className="text-right tabular-nums font-medium">{qty(o.pending)}</TableCell>
                    <TableCell className="text-right tabular-nums">{money2(o.value)}</TableCell>
                    <TableCell className="text-right tabular-nums">{o.overdue ? <Badge variant="destructive">{o.days}</Badge> : o.days}</TableCell>
                    <TableCell>
                      {first && (
                        <div className="flex justify-end">
                          <EntryDialog title={`Received back against ${o.challanNo}`} triggerLabel="Received back" triggerVariant="outline" action={saveJobWorkReceipt}>
                            <input type="hidden" name="challanId" value={o.challanId} />
                            <DateField defaultValue={toISODate(today)} />
                            <TextField name="refNo" label="Job worker's challan no." />
                            {lines.map((l) => (
                              <TextField key={l.itemId} name={`qty_${l.itemId}`} label={`${l.itemName} (pending ${qty(l.pending)} ${l.uqc})`} type="number" step="0.001" defaultValue={String(l.pending)} />
                            ))}
                            <TextAreaField name="note" label="Note (losses, waste)" />
                          </EntryDialog>
                        </div>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableWrap>
      </Panel>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <Segmented items={periods.map((p) => ({ href: `/gst/itc04?${qs(p.key)}`, label: p.label, active: p.key === h.key }))} />
        <a className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border bg-card px-3 text-sm font-medium shadow-xs hover:bg-muted" href={`/export/gst/itc04?${qs(h.key)}`} download data-gst-excel>
          Excel
        </a>
      </div>
      <p className="mb-3 text-xs text-muted-foreground">ITC-04 is filed half-yearly (by 25 October and 25 April) when yearly turnover is above ₹5 crore, otherwise once a year (by 25 April).</p>

      <Panel className="mb-5" title="Table 4: goods sent to job workers" description={h.label} contentClassName="px-0 md:px-2 lg:px-4">
        <TableWrap>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Challan</TableHead>
                <TableHead>Job worker</TableHead>
                <TableHead>GSTIN / state</TableHead>
                <TableHead>Goods</TableHead>
                <TableHead>HSN</TableHead>
                <TableHead className="text-right">Quantity</TableHead>
                <TableHead className="text-right">Taxable value</TableHead>
                <TableHead className="text-right">GST rate</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {report.sent.length === 0 && <EmptyRow cols={8} text="No goods sent in this period." />}
              {report.sent.map((s, i) => (
                <TableRow key={i} data-itc04-sent>
                  <TableCell>
                    <div className="font-medium">{s.challanNo}</div>
                    <div className="text-xs text-muted-foreground">{fmtDate(s.date)}</div>
                  </TableCell>
                  <TableCell>{s.jobWorker}</TableCell>
                  <TableCell className="font-mono text-xs">{s.gstin || s.state}</TableCell>
                  <TableCell>{s.description}</TableCell>
                  <TableCell className="font-mono text-xs">{s.hsn || "-"}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {qty(s.qty)} {s.uqc}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{money2(s.taxable)}</TableCell>
                  <TableCell className="text-right tabular-nums">{s.rate}%</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableWrap>
      </Panel>

      <Panel className="mb-5" title="Table 5A: goods received back" description={h.label} contentClassName="px-0 md:px-2 lg:px-4">
        <TableWrap>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Original challan</TableHead>
                <TableHead>Job worker</TableHead>
                <TableHead>Job worker&apos;s challan</TableHead>
                <TableHead>Goods</TableHead>
                <TableHead className="text-right">Quantity</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {report.received.length === 0 && <EmptyRow cols={5} text="Nothing received back in this period." />}
              {report.received.map((r, i) => (
                <TableRow key={i} data-itc04-received>
                  <TableCell>
                    <div className="font-medium">{r.challanNo}</div>
                    <div className="text-xs text-muted-foreground">{fmtDate(r.challanDate)}</div>
                  </TableCell>
                  <TableCell>{r.jobWorker}</TableCell>
                  <TableCell>
                    <div>{r.refNo}</div>
                    <div className="text-xs text-muted-foreground">{fmtDate(r.date)}</div>
                  </TableCell>
                  <TableCell>{r.description}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {qty(r.qty)} {r.uqc}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableWrap>
      </Panel>

      <Panel title="All challans and receipts" contentClassName="px-0 md:px-2 lg:px-4">
        <TableWrap>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Document</TableHead>
                <TableHead>Job worker</TableHead>
                <TableHead className="w-16" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {challans.length === 0 && <EmptyRow cols={4} text="No job work yet." />}
              {[...challans].reverse().map((c) => (
                <TableRow key={`c${c.id}`} data-jw-challan>
                  <TableCell>{fmtDate(c.date)}</TableCell>
                  <TableCell>
                    Challan {c.challanNo}
                    {receipts
                      .filter((r) => r.challanId === c.id)
                      .map((r) => (
                        <div key={r.id} className="flex items-center gap-1 text-xs text-muted-foreground" data-jw-receipt>
                          Back on {fmtDate(r.date)} ({r.refNo})
                          <ActionButton action={deleteJobWorkReceipt.bind(null, r.id)} label="Delete receipt" confirm="Delete this receipt of goods back?" danger>
                            <Trash2 />
                          </ActionButton>
                        </div>
                      ))}
                  </TableCell>
                  <TableCell>{c.partyName}</TableCell>
                  <TableCell>
                    <ActionButton action={deleteJobWorkChallan.bind(null, c.id)} label="Delete challan" confirm="Delete this job work challan? This cannot be undone." danger>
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
