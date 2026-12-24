import { Panel, TableWrap } from "@/components/layout/page";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { AmendedDoc, Amendments } from "@/lib/gst-amend";
import { rateRows } from "@/lib/gst-math";
import { Num, TaxCells, dateText, pos, taxHeads } from "./common";

/** One row per amended document and rate, with the first number and date next to the revised ones. */
function AmendTable({ docs, withGstin }: { docs: AmendedDoc[]; withGstin: boolean }) {
  const rows = docs.flatMap((d) => rateRows(d).map((r, i) => ({ d, r, first: i === 0 })));
  const first = [...(withGstin ? ["GSTIN", "Party"] : ["Party"]), "Original no.", "Original date", "Revised no.", "Revised date", "Value", "Place of supply", "Rate"];
  return (
    <TableWrap>
      <Table data-gst-table data-gst-amendments>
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
          {rows.length === 0 && (
            <TableRow>
              <TableCell colSpan={first.length + 5} className="py-8 text-center text-muted-foreground">
                No amendments in this period.
              </TableCell>
            </TableRow>
          )}
          {rows.map(({ d, r, first: f }) => (
            <TableRow key={`${d.kind}-${d.id}-${r.rt}`}>
              {withGstin && <TableCell className="font-mono text-xs">{f ? d.gstin : ""}</TableCell>}
              <TableCell>{f ? d.partyName : ""}</TableCell>
              <TableCell>{f ? d.origNo : ""}</TableCell>
              <TableCell className="whitespace-nowrap">{f ? dateText(d.origDate) : ""}</TableCell>
              <TableCell>{f ? d.no : ""}</TableCell>
              <TableCell className="whitespace-nowrap">{f ? dateText(d.date) : ""}</TableCell>
              {f ? <Num v={d.total} /> : <TableCell />}
              <TableCell className="whitespace-nowrap">{f ? pos(d.pos) : ""}</TableCell>
              <TableCell className="text-right">{r.rt}%</TableCell>
              <TaxCells t={r} />
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableWrap>
  );
}

/** GSTR-1 tables 9A and 9C: invoices and credit notes edited after the GSTR-1 of their month was filed. */
export function AmendmentPanels({ am }: { am: Amendments }) {
  return (
    <>
      <Panel title="Amended B2B invoices (9A, B2BA)" description="Invoices to registered buyers edited after their GSTR-1 was filed. Report them in this month's return." className="mb-5">
        <AmendTable docs={am.b2ba} withGstin />
      </Panel>
      <Panel title="Amended B2C large invoices (9A, B2CLA)" className="mb-5">
        <AmendTable docs={am.b2cla} withGstin={false} />
      </Panel>
      <Panel title="Amended credit notes to registered buyers (9C, CDNRA)" className="mb-5">
        <AmendTable docs={am.cdnra} withGstin />
      </Panel>
      {am.other.length > 0 && (
        <Panel title="Other amended documents" description="B2C small sales, exports and their notes: correct them in table 10 (B2CSA) or 9A (EXPA) on the portal" className="mb-5">
          <AmendTable docs={am.other} withGstin={false} />
        </Panel>
      )}
    </>
  );
}

export const amendmentCount = (am: Amendments) => am.b2ba.length + am.b2cla.length + am.cdnra.length + am.other.length;
