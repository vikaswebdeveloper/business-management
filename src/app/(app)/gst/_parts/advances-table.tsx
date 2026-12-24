import { Panel, TableWrap } from "@/components/layout/page";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { AdvanceRow } from "@/lib/advances";
import { TaxCells, pos, taxHeads } from "./common";

const tax = (r: AdvanceRow) => ({ txval: r.adAmt, iamt: r.iamt, camt: r.camt, samt: r.samt, csamt: r.csamt });

/** GSTR-1 tables 11A (advances received, not invoiced in the same period) and 11B (earlier advances now invoiced). */
export function AdvanceTables({ at, atadj }: { at: AdvanceRow[]; atadj: AdvanceRow[] }) {
  return (
    <>
      <AdvanceTable
        rows={at}
        title="Advances received (11A)"
        description="Advances for services received in this period and not yet adjusted against an invoice of the same period. Advances for goods carry no GST."
      />
      <AdvanceTable rows={atadj} title="Advances adjusted (11B)" description="Advances from earlier periods adjusted against invoices raised in this period" />
    </>
  );
}

function AdvanceTable({ rows, title, description }: { rows: AdvanceRow[]; title: string; description: string }) {
  const heads = taxHeads();
  heads[0] = "Advance (taxable)";
  return (
    <Panel title={title} description={description} className="mb-5">
      <TableWrap>
        <Table data-gst-table data-advances>
          <TableHeader>
            <TableRow>
              <TableHead>Type</TableHead>
              <TableHead>Place of supply</TableHead>
              <TableHead className="text-right">Rate</TableHead>
              {heads.map((h) => (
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
                  Nothing to report for this period.
                </TableCell>
              </TableRow>
            )}
            {rows.map((r) => (
              <TableRow key={`${r.splyTy}-${r.pos}-${r.rt}`}>
                <TableCell>{r.splyTy === "INTRA" ? "Within the state" : "Other state"}</TableCell>
                <TableCell>{pos(r.pos)}</TableCell>
                <TableCell className="text-right">{r.rt}%</TableCell>
                <TaxCells t={tax(r)} />
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableWrap>
    </Panel>
  );
}
