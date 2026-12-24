import { Suspense } from "react";
import type { Metadata } from "next";
import { PageHeader, Panel, TableWrap } from "@/components/layout/page";
import { Loading } from "@/components/layout/loading";
import { Segmented } from "@/components/layout/segmented";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { addTax, buildGstr1, rateRows, withoutPayment, ZERO, type GstDoc, type HsnRow, type Tax } from "@/lib/gst-math";
import { loadGst } from "@/lib/gst-reports";
import { AdvanceTables } from "../_parts/advances-table";
import { AmendmentPanels, amendmentCount } from "../_parts/amendments";
import { amendmentsFor } from "@/lib/gst-round2";
import { Downloads, GstTabs, Num, Period, TaxCells, taxHeads, dateText, gstPage, one, periodQs, pos, type SP } from "../_parts/common";

export const metadata: Metadata = { title: "GSTR-1" };

const TABS = [
  { key: "b2b", label: "B2B (4A, 4B, 6B, 6C)" },
  { key: "b2cl", label: "B2C large (5)" },
  { key: "b2cs", label: "B2C small (7)" },
  { key: "cdnr", label: "Credit notes, registered (9B)" },
  { key: "cdnur", label: "Credit notes, unregistered (9B)" },
  { key: "exp", label: "Exports (6A)" },
  { key: "nil", label: "Nil, exempt, non-GST (8)" },
  { key: "at", label: "Advances (11A, 11B)" },
  { key: "hsn", label: "HSN summary (12)" },
  { key: "docs", label: "Documents issued (13)" },
  { key: "amend", label: "Amendments (9A, 9C)" },
] as const;

export default function Page({ searchParams }: PageProps<"/gst/gstr1">) {
  return (
    <Suspense fallback={<Loading />}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

function Heads({ first }: { first: string[] }) {
  return (
    <TableHeader>
      <TableRow>
        {first.map((h) => (
          <TableHead key={h}>{h}</TableHead>
        ))}
        {taxHeads().map((h) => (
          <TableHead key={h} className="text-right">
            {h}
          </TableHead>
        ))}
      </TableRow>
    </TableHeader>
  );
}

function Total({ span, t }: { span: number; t: Tax }) {
  return (
    <TableFooter>
      <TableRow>
        <TableCell colSpan={span} className="font-medium">
          Total
        </TableCell>
        <TaxCells t={t} />
      </TableRow>
    </TableFooter>
  );
}

const sum = (rows: Tax[]) => rows.reduce((s, r) => addTax(s, r), ZERO);

/** Invoice-wise table: one row per invoice and rate, like the portal. */
function DocTable({ docs, withGstin, label, extra }: { docs: GstDoc[]; withGstin: boolean; label: string; extra?: "notes" | "zeroRated" }) {
  const rows = docs.flatMap((d) => rateRows(d).map((r, i) => ({ d, r, first: i === 0 })));
  const extraHead = extra === "notes" ? ["Against invoice"] : extra === "zeroRated" ? ["Type"] : [];
  const first = [...(withGstin ? ["GSTIN", "Party"] : ["Party"]), label, ...extraHead, "Date", "Value", "Place of supply", "Rate"];
  return (
    <TableWrap>
      <Table data-gst-table>
        <Heads first={first} />
        <TableBody>
          {rows.length === 0 && (
            <TableRow>
              <TableCell colSpan={first.length + 5} className="py-8 text-center text-muted-foreground">
                Nothing to report for this period.
              </TableCell>
            </TableRow>
          )}
          {rows.map(({ d, r, first: f }) => (
            <TableRow key={`${d.id}-${r.rt}`}>
              {withGstin && <TableCell className="font-mono text-xs">{f ? d.gstin : ""}</TableCell>}
              <TableCell>{f ? d.partyName : ""}</TableCell>
              <TableCell>{f ? d.no : ""}</TableCell>
              {extra === "notes" && (
                <TableCell className="whitespace-nowrap" data-original-invoice>
                  {f && d.refNo ? `${d.refNo}${d.refDate ? `, ${dateText(d.refDate)}` : ""}${d.reasonCode ? ` (reason ${d.reasonCode})` : ""}` : ""}
                </TableCell>
              )}
              {extra === "zeroRated" && <TableCell className="whitespace-nowrap">{f ? (withoutPayment(d) ? "Without IGST (LUT)" : "With IGST") : ""}</TableCell>}
              <TableCell className="whitespace-nowrap">{f ? dateText(d.date) : ""}</TableCell>
              {f ? <Num v={d.total} /> : <TableCell />}
              <TableCell className="whitespace-nowrap">{f ? pos(d.pos) : ""}</TableCell>
              <TableCell className="text-right">{r.rt}%</TableCell>
              <TaxCells t={r} />
            </TableRow>
          ))}
        </TableBody>
        {rows.length > 0 && <Total span={first.length} t={sum(rows.map((x) => x.r))} />}
      </Table>
    </TableWrap>
  );
}

function HsnTable({ rows, title }: { rows: HsnRow[]; title: string }) {
  const first = ["HSN", "Description", "Unit", "Quantity", "Rate"];
  return (
    <Panel title={title} className="mb-5">
      <TableWrap>
        <Table data-gst-table>
          <Heads first={first} />
          <TableBody>
            {rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={10} className="py-8 text-center text-muted-foreground">
                  Nothing to report.
                </TableCell>
              </TableRow>
            )}
            {rows.map((h) => (
              <TableRow key={`${h.hsn}-${h.uqc}-${h.rt}`}>
                <TableCell className="font-mono">{h.hsn || <span className="text-amber-600">missing</span>}</TableCell>
                <TableCell>{h.desc}</TableCell>
                <TableCell>{h.uqc}</TableCell>
                <TableCell className="text-right tabular-nums">{h.qty}</TableCell>
                <TableCell className="text-right">{h.rt}%</TableCell>
                <TaxCells t={h} />
              </TableRow>
            ))}
          </TableBody>
          {rows.length > 0 && <Total span={first.length} t={sum(rows)} />}
        </Table>
      </TableWrap>
    </Panel>
  );
}

async function Content({ searchParams }: { searchParams: Promise<SP> }) {
  const { sp, period, ctx, today, composition } = await gstPage(searchParams);
  const tab = TABS.find((t) => t.key === one(sp, "t"))?.key ?? "b2b";
  const [data, am] = await Promise.all([loadGst(period), amendmentsFor(period)]);
  const g = buildGstr1(data.sales, data.creditNotes, ctx.sellerState, data.cancelledInvoices, data.advances);
  const count: Record<string, number> = {
    b2b: g.b2b.length,
    b2cl: g.b2cl.length,
    b2cs: g.b2cs.length,
    cdnr: g.cdnr.length,
    cdnur: g.cdnur.length,
    exp: g.exp.length,
    nil: g.nil.length,
    at: (g.at?.length ?? 0) + (g.atadj?.length ?? 0),
    hsn: g.hsnB2b.length + g.hsnB2c.length,
    docs: g.docs.length,
    amend: amendmentCount(am),
  };

  return (
    <div data-gstr1>
      <PageHeader title="GSTR-1" description={`Details of outward supplies (sales) for ${period.label}, table by table as on the GST portal.`}>
        <Period period={period} today={today} />
        <Downloads report="gstr1" period={period} />
      </PageHeader>
      <GstTabs active="/gst/gstr1" period={period} composition={composition} />
      {composition && (
        <Panel className="mb-5">
          <p className="text-sm">This business is on the composition scheme, which files CMP-08 and GSTR-4 instead of GSTR-1.</p>
        </Panel>
      )}

      <div className="mb-4 overflow-x-auto">
        <Segmented items={TABS.map((t) => ({ href: `/gst/gstr1?${periodQs(period, { t: t.key })}`, label: `${t.label} ${count[t.key] ? `(${count[t.key]})` : ""}`.trim(), active: t.key === tab }))} />
      </div>

      {tab === "b2b" && (
        <Panel title="B2B invoices (4A, 4B, 6B, 6C)" description="Sales to registered businesses, including SEZ units">
          <DocTable docs={g.b2b} withGstin label="Invoice no." />
        </Panel>
      )}
      {tab === "b2cl" && (
        <Panel title="B2C large invoices (5)" description="Sales to unregistered buyers in another state, over ₹1,00,000 per invoice">
          <DocTable docs={g.b2cl} withGstin={false} label="Invoice no." />
        </Panel>
      )}
      {tab === "b2cs" && (
        <Panel title="B2C small (7)" description="All other sales to unregistered buyers, totalled by place of supply and rate (net of their credit notes)">
          <TableWrap>
            <Table data-gst-table>
              <Heads first={["Type", "Place of supply", "Rate"]} />
              <TableBody>
                {g.b2cs.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={8} className="py-8 text-center text-muted-foreground">
                      Nothing to report for this period.
                    </TableCell>
                  </TableRow>
                )}
                {g.b2cs.map((r) => (
                  <TableRow key={`${r.splyTy}-${r.pos}-${r.rt}`}>
                    <TableCell>{r.splyTy === "INTRA" ? "Within the state" : "Other state"}</TableCell>
                    <TableCell>{pos(r.pos)}</TableCell>
                    <TableCell className="text-right">{r.rt}%</TableCell>
                    <TaxCells t={r} />
                  </TableRow>
                ))}
              </TableBody>
              {g.b2cs.length > 0 && <Total span={3} t={sum(g.b2cs)} />}
            </Table>
          </TableWrap>
        </Panel>
      )}
      {tab === "cdnr" && (
        <Panel title="Credit notes to registered buyers (9B)" description="Returns from clients who have a GSTIN">
          <DocTable docs={g.cdnr} withGstin label="Note no." extra="notes" />
        </Panel>
      )}
      {tab === "cdnur" && (
        <Panel title="Credit notes to unregistered buyers (9B)" description="Only for B2C large invoices and exports; smaller ones reduce table 7">
          <DocTable docs={g.cdnur} withGstin={false} label="Note no." extra="notes" />
        </Panel>
      )}
      {tab === "exp" && (
        <Panel title="Exports (6A)" description="Sales to parties abroad, with or without payment of IGST">
          <DocTable docs={g.exp} withGstin={false} label="Invoice no." extra="zeroRated" />
        </Panel>
      )}
      {tab === "nil" && (
        <Panel title="Nil rated, exempt and non-GST supplies (8)">
          <TableWrap>
            <Table data-gst-table>
              <TableHeader>
                <TableRow>
                  <TableHead>Description</TableHead>
                  <TableHead className="text-right">Nil rated</TableHead>
                  <TableHead className="text-right">Exempt</TableHead>
                  <TableHead className="text-right">Non-GST</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(
                  [
                    ["INTRB2B", "Inter-state to registered persons"],
                    ["INTRAB2B", "Intra-state to registered persons"],
                    ["INTRB2C", "Inter-state to unregistered persons"],
                    ["INTRAB2C", "Intra-state to unregistered persons"],
                  ] as const
                ).map(([k, label]) => {
                  const r = g.nil.find((x) => x.splyTy === k) ?? { nil: 0, exempt: 0, nonGst: 0 };
                  return (
                    <TableRow key={k}>
                      <TableCell>{label}</TableCell>
                      <Num v={r.nil} />
                      <Num v={r.exempt} />
                      <Num v={r.nonGst} />
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableWrap>
        </Panel>
      )}
      {tab === "amend" && <AmendmentPanels am={am} />}
      {tab === "at" && <AdvanceTables at={g.at ?? []} atadj={g.atadj ?? []} />}
      {tab === "hsn" && (
        <>
          <HsnTable rows={g.hsnB2b} title="HSN summary: sales to registered buyers (12, B2B)" />
          <HsnTable rows={g.hsnB2c} title="HSN summary: sales to unregistered buyers (12, B2C)" />
        </>
      )}
      {tab === "docs" && (
        <Panel title="Documents issued (13)">
          <TableWrap>
            <Table data-gst-table>
              <TableHeader>
                <TableRow>
                  <TableHead>Document</TableHead>
                  <TableHead>From</TableHead>
                  <TableHead>To</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead className="text-right">Cancelled</TableHead>
                  <TableHead className="text-right">Net issued</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {g.docs.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">
                      No documents in this period.
                    </TableCell>
                  </TableRow>
                )}
                {g.docs.map((r) => (
                  <TableRow key={r.type}>
                    <TableCell>{r.type}</TableCell>
                    <TableCell>{r.from}</TableCell>
                    <TableCell>{r.to}</TableCell>
                    <TableCell className="text-right tabular-nums">{r.total}</TableCell>
                    <TableCell className="text-right tabular-nums">{r.cancelled}</TableCell>
                    <TableCell className="text-right tabular-nums">{r.net}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableWrap>
        </Panel>
      )}
    </div>
  );
}
