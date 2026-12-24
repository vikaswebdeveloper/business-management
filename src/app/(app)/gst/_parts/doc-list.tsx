import { TableWrap } from "@/components/layout/page";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { addTax, ZERO, type GstDoc } from "@/lib/gst-math";
import { Num, TaxCells, dateText, pos, taxHeads } from "./common";

/** One row per document with its totals (IFF and other short lists). */
export function DocList({ docs, label, empty = "Nothing to report for this period." }: { docs: GstDoc[]; label: string; empty?: string }) {
  const first = ["GSTIN", "Party", label, "Date", "Value", "Place of supply"];
  const total = docs.reduce((s, d) => addTax(s, d), ZERO);
  return (
    <TableWrap>
      <Table data-gst-table>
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
        <TableBody>
          {docs.length === 0 && (
            <TableRow>
              <TableCell colSpan={first.length + 5} className="py-8 text-center text-muted-foreground">
                {empty}
              </TableCell>
            </TableRow>
          )}
          {docs.map((d) => (
            <TableRow key={`${d.kind}-${d.id}`}>
              <TableCell className="font-mono text-xs">{d.gstin}</TableCell>
              <TableCell>{d.partyName}</TableCell>
              <TableCell>{d.no}</TableCell>
              <TableCell className="whitespace-nowrap">{dateText(d.date)}</TableCell>
              <Num v={d.total} />
              <TableCell className="whitespace-nowrap">{pos(d.pos)}</TableCell>
              <TaxCells t={d} />
            </TableRow>
          ))}
        </TableBody>
        {docs.length > 0 && (
          <TableFooter>
            <TableRow>
              <TableCell colSpan={first.length} className="font-medium">
                Total
              </TableCell>
              <TaxCells t={total} />
            </TableRow>
          </TableFooter>
        )}
      </Table>
    </TableWrap>
  );
}
