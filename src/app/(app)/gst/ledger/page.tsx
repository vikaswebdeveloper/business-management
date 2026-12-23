import { Suspense } from "react";
import type { Metadata } from "next";
import { PageHeader, Panel, TableWrap } from "@/components/layout/page";
import { Loading } from "@/components/layout/loading";
import { Segmented } from "@/components/layout/segmented";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { kindLabel, partyRegister, taxRegister, type PartyGstRow } from "@/lib/gst-math";
import { loadGst } from "@/lib/gst-reports";
import { Downloads, GstTabs, Num, Period, TaxCells, TAX_HEADS, dateText, gstPage, one, periodQs, type SP } from "../_parts/common";

export const metadata: Metadata = { title: "GST tax registers" };

export default function Page({ searchParams }: PageProps<"/gst/ledger">) {
  return (
    <Suspense fallback={<Loading />}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

function PartyTable({ rows }: { rows: PartyGstRow[] }) {
  return (
    <TableWrap>
      <Table data-gst-table>
        <TableHeader>
          <TableRow>
            <TableHead>Party</TableHead>
            <TableHead>GSTIN</TableHead>
            <TableHead className="text-right">Documents</TableHead>
            {TAX_HEADS.map((h) => (
              <TableHead key={h} className="text-right">
                {h}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.length === 0 && (
            <TableRow>
              <TableCell colSpan={8} className="py-8 text-center text-muted-foreground">
                Nothing in this period.
              </TableCell>
            </TableRow>
          )}
          {rows.map((r) => (
            <TableRow key={`${r.party}-${r.gstin}`}>
              <TableCell>{r.party}</TableCell>
              <TableCell className="font-mono text-xs">{r.gstin || "Unregistered"}</TableCell>
              <TableCell className="text-right tabular-nums">{r.docs}</TableCell>
              <TaxCells t={r} />
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableWrap>
  );
}

async function Content({ searchParams }: { searchParams: Promise<SP> }) {
  const { sp, period, today, composition } = await gstPage(searchParams);
  const tab = one(sp, "t") === "party" ? "party" : "tax";
  const data = await loadGst(period);
  return (
    <div data-gst-ledger>
      <PageHeader title="GST tax registers" description={`Output tax on sales and input tax on purchases for ${period.label}.`}>
        <Period period={period} today={today} />
        <Downloads report="ledger" period={period} json={false} />
      </PageHeader>
      <GstTabs active="/gst/ledger" period={period} composition={composition} />
      <div className="mb-4">
        <Segmented
          items={[
            { href: `/gst/ledger?${periodQs(period)}`, label: "Tax register", active: tab === "tax" },
            { href: `/gst/ledger?${periodQs(period, { t: "party" })}`, label: "Party-wise", active: tab === "party" },
          ]}
        />
      </div>
      {tab === "tax" ? (
        <Panel title="Output and input tax by date" description="Balance is tax payable before set-off; a negative balance is extra credit">
          <TableWrap>
            <Table data-gst-table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>No.</TableHead>
                  <TableHead>Party</TableHead>
                  <TableHead className="text-right">Taxable value</TableHead>
                  <TableHead className="text-right">Output tax</TableHead>
                  <TableHead className="text-right">Input tax</TableHead>
                  <TableHead className="text-right">Balance</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(() => {
                  const rows = taxRegister(data);
                  if (!rows.length)
                    return (
                      <TableRow>
                        <TableCell colSpan={8} className="py-8 text-center text-muted-foreground">
                          Nothing in this period.
                        </TableCell>
                      </TableRow>
                    );
                  return rows.map((r, i) => (
                    <TableRow key={`${r.kind}-${r.no}-${i}`}>
                      <TableCell className="whitespace-nowrap">{dateText(r.date)}</TableCell>
                      <TableCell>{kindLabel(r.kind)}</TableCell>
                      <TableCell>{r.no}</TableCell>
                      <TableCell>{r.party}</TableCell>
                      <Num v={r.txval} />
                      <Num v={r.output} />
                      <Num v={r.input} />
                      <Num v={r.balance} className="font-medium" />
                    </TableRow>
                  ));
                })()}
              </TableBody>
            </Table>
          </TableWrap>
        </Panel>
      ) : (
        <>
          <Panel title="Sales by party (less credit notes)" className="mb-5">
            <PartyTable rows={partyRegister(data.sales, data.creditNotes)} />
          </Panel>
          <Panel title="Purchases by party (less debit notes)">
            <PartyTable rows={partyRegister([...data.purchases, ...data.expenses], data.debitNotes)} />
          </Panel>
        </>
      )}
    </div>
  );
}
