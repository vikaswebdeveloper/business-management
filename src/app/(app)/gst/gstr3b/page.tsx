import { Suspense } from "react";
import type { Metadata } from "next";
import { PageHeader, Panel, TableWrap } from "@/components/layout/page";
import { Loading } from "@/components/layout/loading";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { addTax, buildGstr3b, ZERO, type Heads, type Tax } from "@/lib/gst-math";
import { loadGst } from "@/lib/gst-reports";
import { applyItcAdjustments } from "@/lib/gst-itc";
import { itcAdjustments } from "@/lib/gst-round2";
import { Downloads, GstTabs, Num, Period, TaxCells, sgstName, taxHeads, gstPage, m2, pos, type SP } from "../_parts/common";

export const metadata: Metadata = { title: "GSTR-3B" };

export default function Page({ searchParams }: PageProps<"/gst/gstr3b">) {
  return (
    <Suspense fallback={<Loading />}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

function TaxTable({ rows, total }: { rows: { label: string; t: Tax }[]; total?: Tax }) {
  return (
    <TableWrap>
      <Table data-gst-table>
        <TableHeader>
          <TableRow>
            <TableHead>Nature of supplies</TableHead>
            {taxHeads().map((h) => (
              <TableHead key={h} className="text-right">
                {h}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.label}>
              <TableCell className="min-w-64">{r.label}</TableCell>
              <TaxCells t={r.t} />
            </TableRow>
          ))}
        </TableBody>
        {total && (
          <TableFooter>
            <TableRow>
              <TableCell className="font-medium">Total</TableCell>
              <TaxCells t={total} />
            </TableRow>
          </TableFooter>
        )}
      </Table>
    </TableWrap>
  );
}

const headName = (k: keyof Heads) => ({ i: "IGST", c: "CGST", s: sgstName(), cs: "Cess" })[k];
const KEYS: (keyof Heads)[] = ["i", "c", "s", "cs"];

async function Content({ searchParams }: { searchParams: Promise<SP> }) {
  const { period, ctx, today, composition } = await gstPage(searchParams);
  const [data, adj] = await Promise.all([loadGst(period), itcAdjustments(period)]);
  // credit reversed under rules 37, 42 and 43 and reclaimed later (recorded on the Credit reversals page)
  const r = applyItcAdjustments(buildGstr3b(data, ctx.sellerState), adj);
  const itcAvl = addTax(addTax(addTax(r.itcImport, r.itcImportServices), r.itcReverse), r.itcOther);
  const so = r.setOff;
  const usedBy = (from: keyof Heads, to: keyof Heads) => so.used.find((u) => u.from === from && u.to === to)?.amount ?? 0;

  return (
    <div data-gstr3b>
      <PageHeader title="GSTR-3B" description={`Monthly summary return and tax payment for ${period.label}.`}>
        <Period period={period} today={today} />
        <Downloads report="gstr3b" period={period} />
      </PageHeader>
      <GstTabs active="/gst/gstr3b" period={period} composition={composition} />

      <Panel title="3.1 Outward supplies and inward supplies liable to reverse charge" className="mb-5">
        <TaxTable
          rows={[
            { label: "(a) Outward taxable supplies (other than zero rated, nil rated and exempted)", t: r.a },
            { label: "(b) Outward taxable supplies (zero rated: exports and SEZ)", t: r.b },
            { label: "(c) Other outward supplies (nil rated, exempted)", t: r.c },
            { label: "(d) Inward supplies (liable to reverse charge)", t: r.d },
            { label: "(e) Non-GST outward supplies", t: r.e },
          ]}
        />
      </Panel>

      <Panel title="3.2 Inter-state supplies to unregistered persons, composition taxable persons and UIN holders" className="mb-5">
        <TableWrap>
          <Table data-gst-table>
            <TableHeader>
              <TableRow>
                <TableHead>Supplies made to</TableHead>
                <TableHead>Place of supply</TableHead>
                <TableHead className="text-right">Taxable value</TableHead>
                <TableHead className="text-right">IGST</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {r.interUnreg.length + r.interComp.length === 0 && (
                <TableRow>
                  <TableCell colSpan={4} className="py-6 text-center text-muted-foreground">
                    None in this period.
                  </TableCell>
                </TableRow>
              )}
              {r.interUnreg.map((x) => (
                <TableRow key={`u-${x.pos}`}>
                  <TableCell>Unregistered persons</TableCell>
                  <TableCell>{pos(x.pos)}</TableCell>
                  <Num v={x.txval} />
                  <Num v={x.iamt} />
                </TableRow>
              ))}
              {r.interComp.map((x) => (
                <TableRow key={`c-${x.pos}`}>
                  <TableCell>Composition taxable persons</TableCell>
                  <TableCell>{pos(x.pos)}</TableCell>
                  <Num v={x.txval} />
                  <Num v={x.iamt} />
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableWrap>
      </Panel>

      <Panel title="4 Eligible input tax credit" className="mb-5">
        <TaxTable
          rows={[
            { label: "(A)(1) Import of goods", t: r.itcImport },
            { label: "(A)(2) Import of services", t: r.itcImportServices },
            { label: "(A)(3) Inward supplies liable to reverse charge", t: r.itcReverse },
            { label: "(A)(5) All other ITC (purchases and expenses, less debit notes)", t: r.itcOther },
            { label: "(B)(1) ITC reversed: rules 38, 42, 43 and section 17(5)", t: { ...ZERO, iamt: -r.itcReversed.iamt, camt: -r.itcReversed.camt, samt: -r.itcReversed.samt, csamt: -r.itcReversed.csamt } },
            { label: "(B)(2) ITC reversed: others (supplier not paid in 180 days)", t: { ...ZERO, iamt: -r.itcReversedOthers.iamt, camt: -r.itcReversedOthers.camt, samt: -r.itcReversedOthers.samt, csamt: -r.itcReversedOthers.csamt } },
          ]}
          total={addTax(addTax(itcAvl, r.itcReversed, -1), r.itcReversedOthers, -1)}
        />
        <p className="mt-2 text-xs text-muted-foreground">(C) Net ITC available is the total row: {m2(r.itcNet.iamt + r.itcNet.camt + r.itcNet.samt + r.itcNet.csamt)}.</p>
        {r.itcReclaimed.iamt + r.itcReclaimed.camt + r.itcReclaimed.samt + r.itcReclaimed.csamt > 0 && (
          <p className="mt-1 text-xs text-muted-foreground" data-itc-reclaimed>
            (D)(1) ITC reclaimed after paying suppliers, reversed earlier under (B)(2): {m2(r.itcReclaimed.iamt + r.itcReclaimed.camt + r.itcReclaimed.samt + r.itcReclaimed.csamt)} (included in (A)(5)).
          </p>
        )}
      </Panel>

      <Panel title="5 Values of exempt, nil rated and non-GST inward supplies" className="mb-5">
        <TableWrap>
          <Table data-gst-table>
            <TableHeader>
              <TableRow>
                <TableHead>Nature of supplies</TableHead>
                <TableHead className="text-right">Inter-state</TableHead>
                <TableHead className="text-right">Intra-state</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow>
                <TableCell>From a supplier under composition scheme, exempt and nil rated supply</TableCell>
                <Num v={r.inwardExempt.inter} />
                <Num v={r.inwardExempt.intra} />
              </TableRow>
              <TableRow>
                <TableCell>Non-GST supply</TableCell>
                <Num v={r.inwardNonGst.inter} />
                <Num v={r.inwardNonGst.intra} />
              </TableRow>
            </TableBody>
          </Table>
        </TableWrap>
      </Panel>

      <Panel title="6.1 Payment of tax" description="Credit is used in the order the law requires: IGST credit first, CGST and SGST credit never against each other">
        <TableWrap>
          <Table data-gst-setoff>
            <TableHeader>
              <TableRow>
                <TableHead>Tax</TableHead>
                <TableHead className="text-right">Tax payable</TableHead>
                <TableHead className="text-right">Paid by IGST credit</TableHead>
                <TableHead className="text-right">Paid by CGST credit</TableHead>
                <TableHead className="text-right">Paid by {sgstName()} credit</TableHead>
                <TableHead className="text-right">Paid by cess credit</TableHead>
                <TableHead className="text-right">Paid in cash</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {KEYS.map((k) => (
                <TableRow key={k}>
                  <TableCell>{headName(k)}</TableCell>
                  <Num v={so.liability[k]} />
                  <Num v={usedBy("i", k)} />
                  <Num v={usedBy("c", k)} />
                  <Num v={usedBy("s", k)} />
                  <Num v={usedBy("cs", k)} />
                  <Num v={so.cash[k]} className="font-medium" />
                </TableRow>
              ))}
              {KEYS.some((k) => r.reverseChargeCash[k] > 0) && (
                <TableRow>
                  <TableCell>Reverse charge (cash only)</TableCell>
                  <Num v={r.reverseChargeCash.i + r.reverseChargeCash.c + r.reverseChargeCash.s + r.reverseChargeCash.cs} />
                  <TableCell />
                  <TableCell />
                  <TableCell />
                  <TableCell />
                  <Num v={r.reverseChargeCash.i + r.reverseChargeCash.c + r.reverseChargeCash.s + r.reverseChargeCash.cs} className="font-medium" />
                </TableRow>
              )}
            </TableBody>
          </Table>
        </TableWrap>
        <p className="mt-3 text-sm text-muted-foreground">
          Credit left to carry forward: IGST {m2(so.balance.i)}, CGST {m2(so.balance.c)}, {sgstName()} {m2(so.balance.s)}, cess {m2(so.balance.cs)}.
        </p>
      </Panel>
    </div>
  );
}
