import { money2, qty } from "@/lib/money";
import { amountInWords, round2, stateName } from "@/lib/gst";
import type { Business } from "@/lib/queries";

// A GST document as printed: tax invoice, bill of supply, purchase bill, credit note and debit note.

export type TaxSheetParty = {
  name: string;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  phone?: string | null;
  gstin?: string | null;
  stateCode?: string | null;
};

export type TaxSheetLine = {
  name: string;
  hsn: string | null;
  unit: string;
  quantity: number;
  rate: number;
  taxable: number;
  gstRate: number;
  cgst: number;
  sgst: number;
  igst: number;
  cess: number;
};

export type TaxSheetTotals = { taxable: number; cgst: number; sgst: number; igst: number; cess: number; roundOff: number; total: number };

const n = (v: unknown) => Number(String(v ?? 0)) || 0;

/** Lines grouped by HSN code and rate, as the HSN summary on an invoice. */
export function hsnSummary(lines: TaxSheetLine[]) {
  const map = new Map<string, { hsn: string; rate: number; taxable: number; cgst: number; sgst: number; igst: number; cess: number }>();
  for (const l of lines) {
    const key = `${l.hsn ?? "-"}|${l.gstRate}`;
    const g = map.get(key) ?? { hsn: l.hsn ?? "-", rate: l.gstRate, taxable: 0, cgst: 0, sgst: 0, igst: 0, cess: 0 };
    g.taxable = round2(g.taxable + l.taxable);
    g.cgst = round2(g.cgst + l.cgst);
    g.sgst = round2(g.sgst + l.sgst);
    g.igst = round2(g.igst + l.igst);
    g.cess = round2(g.cess + l.cess);
    map.set(key, g);
  }
  return [...map.values()];
}

/** Convert a saved line (Prisma decimals) for the sheet. */
export function sheetLine(l: {
  item: { name: string; unit: string };
  hsn: string | null;
  quantity: unknown;
  rate: unknown;
  amount: unknown;
  gstRate: unknown;
  cgst: unknown;
  sgst: unknown;
  igst: unknown;
  cess: unknown;
}): TaxSheetLine {
  return {
    name: l.item.name,
    hsn: l.hsn,
    unit: l.item.unit,
    quantity: n(l.quantity),
    rate: n(l.rate),
    taxable: n(l.amount),
    gstRate: n(l.gstRate),
    cgst: n(l.cgst),
    sgst: n(l.sgst),
    igst: n(l.igst),
    cess: n(l.cess),
  };
}

export function sheetTotals(d: { taxable: unknown; cgst: unknown; sgst: unknown; igst: unknown; cess: unknown; roundOff: unknown; amount: unknown }): TaxSheetTotals {
  return { taxable: n(d.taxable), cgst: n(d.cgst), sgst: n(d.sgst), igst: n(d.igst), cess: n(d.cess), roundOff: n(d.roundOff), total: n(d.amount) };
}

function Party({ label, party, extra }: { label: string; party: TaxSheetParty; extra?: [string, string][] }) {
  const code = party.stateCode ?? (party.gstin ? party.gstin.slice(0, 2) : null);
  return (
    <div className="rounded-lg border border-neutral-300 p-3">
      <div className="text-[10px] font-semibold tracking-wider text-neutral-500 uppercase">{label}</div>
      <div className="mt-0.5 text-base font-semibold">{party.name}</div>
      {party.address && <div>{party.address}</div>}
      {(party.city || party.state) && <div>{[party.city, party.state].filter(Boolean).join(", ")}</div>}
      {party.phone && <div>Phone: {party.phone}</div>}
      <div>GSTIN: {party.gstin || "Unregistered"}</div>
      {code && (
        <div>
          State: {stateName(code)} (code {code})
        </div>
      )}
      {extra?.map(([k, v]) => (
        <div key={k}>
          {k}: {v}
        </div>
      ))}
    </div>
  );
}

export function TaxSheet({
  business,
  title,
  meta,
  partyLabel,
  party,
  placeOfSupply,
  reverseCharge,
  lines,
  totals,
  freight,
  chargesTax,
  showBank,
  einvoice,
  note,
  footer,
  leftSign,
}: {
  business: Business;
  title: string;
  meta: [string, string][];
  partyLabel: string;
  party: TaxSheetParty;
  placeOfSupply: string | null;
  reverseCharge?: boolean;
  lines: TaxSheetLine[];
  totals: TaxSheetTotals;
  /** purchases: freight paid on top of the bill */
  freight?: number;
  /** false for a bill of supply: no tax columns */
  chargesTax: boolean;
  showBank?: boolean;
  einvoice?: { irn?: string | null; ackNo?: string | null; ackDate?: string | null; ewayBillNo?: string | null };
  note?: string | null;
  footer?: string | null;
  leftSign: string;
}) {
  const inter = totals.igst > 0 || (!totals.cgst && !totals.sgst && !!placeOfSupply && placeOfSupply !== business.gstState);
  const th = "border border-neutral-300 bg-indigo-50 px-1.5 py-1 text-left text-[10px] font-semibold text-indigo-900 uppercase";
  const td = "border border-neutral-300 px-1.5 py-1";
  const num = `${td} text-right tabular-nums`;
  const totalQty = lines.reduce((s, l) => s + l.quantity, 0);
  const tax = (l: { cgst: number; sgst: number; igst: number; cess: number }) => round2(l.cgst + l.sgst + l.igst + l.cess);
  const summary = hsnSummary(lines);
  const grand = round2(totals.total + (freight ?? 0));
  const legal = business.legalName || business.businessName;
  return (
    <div data-sheet data-tax-sheet className="mx-auto w-full max-w-[210mm] bg-white p-[10mm] text-[12px] text-neutral-900 shadow-xl print:max-w-none print:p-0 print:shadow-none">
      <div className="flex items-start justify-between gap-6 border-b-2 border-indigo-600 pb-3">
        <div>
          <div className="text-xl font-bold text-indigo-700">{business.businessName}</div>
          {legal !== business.businessName && <div className="font-medium">{legal}</div>}
          {business.address && <div>{business.address}</div>}
          {(business.phone || business.email) && <div>{[business.phone, business.email].filter(Boolean).join(" · ")}</div>}
          {business.gstin && <div className="font-medium">GSTIN: {business.gstin}</div>}
          {business.gstState && (
            <div>
              State: {stateName(business.gstState)} (code {business.gstState})
            </div>
          )}
          {business.pan && <div>PAN: {business.pan}</div>}
        </div>
        <div className="text-right">
          <div className="inline-block rounded-md bg-indigo-600 px-3 py-1 text-sm font-semibold tracking-wide text-white uppercase" data-sheet-title>
            {title}
          </div>
          <dl className="mt-2 grid grid-cols-[auto_auto] justify-end gap-x-3 gap-y-0.5 text-right">
            {meta.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-neutral-500">{k}</dt>
                <dd className="font-medium">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-3">
        <Party label={partyLabel} party={party} />
        <div className="rounded-lg border border-neutral-300 p-3">
          <div className="text-[10px] font-semibold tracking-wider text-neutral-500 uppercase">Supply</div>
          <div>
            Place of supply: <b>{placeOfSupply ? `${stateName(placeOfSupply)} (${placeOfSupply})` : "-"}</b>
          </div>
          <div>
            Reverse charge: <b>{reverseCharge ? "Yes" : "No"}</b>
          </div>
          {einvoice?.ewayBillNo && <div>E-way bill no.: {einvoice.ewayBillNo}</div>}
          {einvoice?.irn && <div className="break-all">IRN: {einvoice.irn}</div>}
          {einvoice?.ackNo && (
            <div>
              Ack. no.: {einvoice.ackNo}
              {einvoice.ackDate ? `, ${einvoice.ackDate}` : ""}
            </div>
          )}
        </div>
      </div>

      <table className="mt-3 w-full border-collapse">
        <thead>
          <tr>
            <th className={`${th} w-6`}>#</th>
            <th className={th}>Description</th>
            <th className={th}>HSN/SAC</th>
            <th className={`${th} text-right`}>Qty</th>
            <th className={`${th} text-right`}>Rate</th>
            <th className={`${th} text-right`}>Taxable value</th>
            {chargesTax && <th className={`${th} text-right`}>GST %</th>}
            {chargesTax && <th className={`${th} text-right`}>Tax</th>}
            <th className={`${th} text-right`}>Amount</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((l, i) => (
            <tr key={i}>
              <td className={td}>{i + 1}</td>
              <td className={td}>{l.name}</td>
              <td className={td}>{l.hsn ?? "-"}</td>
              <td className={num}>
                {qty(l.quantity)} {l.unit}
              </td>
              <td className={num}>{money2(l.rate)}</td>
              <td className={num}>{money2(l.taxable)}</td>
              {chargesTax && <td className={num}>{l.gstRate}%</td>}
              {chargesTax && <td className={num}>{money2(tax(l))}</td>}
              <td className={num}>{money2(round2(l.taxable + tax(l)))}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td className={td} colSpan={3}>
              <b>Total</b>
            </td>
            <td className={num}>{qty(totalQty)}</td>
            <td className={td} />
            <td className={num}>{money2(totals.taxable)}</td>
            {chargesTax && <td className={td} />}
            {chargesTax && <td className={num}>{money2(round2(totals.cgst + totals.sgst + totals.igst + totals.cess))}</td>}
            <td className={num}>{money2(round2(totals.taxable + totals.cgst + totals.sgst + totals.igst + totals.cess))}</td>
          </tr>
        </tfoot>
      </table>

      <div className="mt-3 grid grid-cols-[minmax(0,1fr)_16rem] items-start gap-4">
        {chargesTax ? (
          <table className="w-full border-collapse" data-hsn-summary>
            <thead>
              <tr>
                <th className={th}>HSN/SAC</th>
                <th className={`${th} text-right`}>Taxable</th>
                {inter ? (
                  <th className={`${th} text-right`}>IGST</th>
                ) : (
                  <>
                    <th className={`${th} text-right`}>CGST</th>
                    <th className={`${th} text-right`}>SGST</th>
                  </>
                )}
                {totals.cess > 0 && <th className={`${th} text-right`}>Cess</th>}
                <th className={`${th} text-right`}>Total tax</th>
              </tr>
            </thead>
            <tbody>
              {summary.map((g) => (
                <tr key={`${g.hsn}-${g.rate}`}>
                  <td className={td}>
                    {g.hsn} <span className="text-neutral-500">@ {g.rate}%</span>
                  </td>
                  <td className={num}>{money2(g.taxable)}</td>
                  {inter ? (
                    <td className={num}>{money2(g.igst)}</td>
                  ) : (
                    <>
                      <td className={num}>{money2(g.cgst)}</td>
                      <td className={num}>{money2(g.sgst)}</td>
                    </>
                  )}
                  {totals.cess > 0 && <td className={num}>{money2(g.cess)}</td>}
                  <td className={num}>{money2(round2(g.cgst + g.sgst + g.igst + g.cess))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="text-neutral-600">
            {business.gstScheme === "COMPOSITION" ? "Composition taxable person, not eligible to collect tax on supplies." : "No GST is charged on this bill."}
          </p>
        )}
        <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-0.5 rounded-lg border border-neutral-300 p-2.5 tabular-nums">
          <dt>Taxable value</dt>
          <dd className="text-right">{money2(totals.taxable)}</dd>
          {totals.cgst > 0 && (
            <>
              <dt>CGST</dt>
              <dd className="text-right" data-print-cgst>
                {money2(totals.cgst)}
              </dd>
            </>
          )}
          {totals.sgst > 0 && (
            <>
              <dt>SGST</dt>
              <dd className="text-right">{money2(totals.sgst)}</dd>
            </>
          )}
          {totals.igst > 0 && (
            <>
              <dt>IGST</dt>
              <dd className="text-right" data-print-igst>
                {money2(totals.igst)}
              </dd>
            </>
          )}
          {totals.cess > 0 && (
            <>
              <dt>Cess</dt>
              <dd className="text-right">{money2(totals.cess)}</dd>
            </>
          )}
          {totals.roundOff !== 0 && (
            <>
              <dt>Round off</dt>
              <dd className="text-right">{money2(totals.roundOff)}</dd>
            </>
          )}
          {freight !== undefined && freight > 0 && (
            <>
              <dt>Freight</dt>
              <dd className="text-right">{money2(freight)}</dd>
            </>
          )}
          <dt className="border-t pt-1 font-bold">Grand total</dt>
          <dd className="border-t pt-1 text-right font-bold" data-print-total>
            {money2(grand)}
          </dd>
        </dl>
      </div>

      <p className="mt-2">
        <b>Amount in words:</b> {amountInWords(grand)}
      </p>
      {reverseCharge && <p className="mt-1">Tax payable under reverse charge: {money2(round2(totals.cgst + totals.sgst + totals.igst + totals.cess))}</p>}
      {note && (
        <p className="mt-1">
          <b>Note:</b> {note}
        </p>
      )}
      {showBank && (business.bankName || business.bankAccount) && (
        <p className="mt-2">
          <b>Bank details:</b> {[business.bankName, business.bankAccount && `A/c ${business.bankAccount}`, business.bankIfsc && `IFSC ${business.bankIfsc}`].filter(Boolean).join(", ")}
        </p>
      )}
      <div className="mt-14 flex justify-between gap-8">
        <div className="w-56 border-t border-neutral-500 pt-1 text-center text-xs">{leftSign}</div>
        <div className="w-56 text-center text-xs">
          <div className="font-medium">For {legal}</div>
          <div className="mt-10 border-t border-neutral-500 pt-1">Authorised signatory</div>
        </div>
      </div>
      {footer && <p className="mt-5 text-center text-xs text-neutral-500">{footer}</p>}
    </div>
  );
}
