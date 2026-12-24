import { Fragment } from "react";
import { money2, qty } from "@/lib/money";
import { amountInWords, round2, stateName } from "@/lib/gst";
import { sgstLabel } from "@/lib/gst-math";
import { isImageDataUrl, upiLink, type Paper } from "@/lib/print-options";
import type { PrintImages } from "@/lib/print-assets";
import type { Business } from "@/lib/queries";
import { cn } from "@/lib/utils";

// A GST document as printed: tax invoice, bill of supply, purchase bill, credit note and debit note. Other documents
// (quotations, purchase orders) reuse it with their own `title`, `subtitle`, `meta` and `partyLabel`.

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

export type TaxSheetTotals = {
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  cess: number;
  roundOff: number;
  total: number;
};

const n = (v: unknown) => Number(String(v ?? 0)) || 0;

/** Lines grouped by HSN code and rate, as the HSN summary on an invoice. */
export function hsnSummary(lines: TaxSheetLine[]) {
  const map = new Map<
    string,
    {
      hsn: string;
      rate: number;
      taxable: number;
      cgst: number;
      sgst: number;
      igst: number;
      cess: number;
    }
  >();
  for (const l of lines) {
    const key = `${l.hsn ?? "-"}|${l.gstRate}`;
    const g = map.get(key) ?? {
      hsn: l.hsn ?? "-",
      rate: l.gstRate,
      taxable: 0,
      cgst: 0,
      sgst: 0,
      igst: 0,
      cess: 0,
    };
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

export function sheetTotals(d: {
  taxable: unknown;
  cgst: unknown;
  sgst: unknown;
  igst: unknown;
  cess: unknown;
  roundOff: unknown;
  amount: unknown;
}): TaxSheetTotals {
  return {
    taxable: n(d.taxable),
    cgst: n(d.cgst),
    sgst: n(d.sgst),
    igst: n(d.igst),
    cess: n(d.cess),
    roundOff: n(d.roundOff),
    total: n(d.amount),
  };
}

/**
 * Prints one copy per label (rule 48: original, duplicate, triplicate), each on its own page.
 * The print shell's CSS starts every copy after the first on a new page.
 */
export function CopyPages({ labels, children }: { labels: readonly string[]; children: (label: string | undefined) => React.ReactNode }) {
  if (labels.length <= 1) return <div data-copy-page>{children(labels[0])}</div>;
  return (
    <>
      {labels.map((l) => (
        <div key={l} data-copy-page className="mb-6 print:mb-0">
          {children(l)}
        </div>
      ))}
    </>
  );
}

function Party({ label, party }: { label: string; party: TaxSheetParty }) {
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
    </div>
  );
}

export type TaxSheetProps = {
  business: Business;
  /** the heading in the coloured badge: Tax invoice, Bill of supply, Credit note, or e.g. Quotation, Purchase order */
  title: string;
  /** a line under the heading, e.g. "This is not a tax invoice" on a quotation */
  subtitle?: string | null;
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
  einvoice?: {
    irn?: string | null;
    ackNo?: string | null;
    ackDate?: string | null;
    ewayBillNo?: string | null;
  };
  note?: string | null;
  footer?: string | null;
  leftSign: string;
  /** state of whoever charged the tax (the business on sales, the supplier on purchases): UTGST in some union territories */
  sellerState?: string | null;
  /** export or SEZ supply: under LUT without payment of IGST, or with IGST paid */
  zeroRated?: {
    kind: "export" | "sez";
    lut: boolean;
    lutNumber?: string;
    lutValidUpto?: string;
  } | null;
  /** rows after the tax that change what is payable: TCS collected (+) or TDS deducted (-) */
  extra?: { label: string; amount: number }[];
  /** A4 (default), A5, or an 80 mm thermal roll (a compact one-column layout) */
  paper?: Paper;
  /** rule 48 copy marking, e.g. "Original for recipient" */
  copyLabel?: string;
  /** logo and signature images from Settings, Printing */
  images?: PrintImages | null;
  /** terms and conditions (several lines) */
  terms?: string | null;
  /** name printed under the signature line */
  signatory?: string | null;
  /** sale invoices: how to pay by UPI. The amount is the bill total. */
  upi?: { id: string; name?: string | null; note?: string | null } | null;
};

/** Everything both layouts work out from the props. */
function figures(p: TaxSheetProps) {
  const { business, totals, freight, extra, lines, placeOfSupply, sellerState } = p;
  const sg = sgstLabel(sellerState === undefined ? business.gstState : sellerState);
  const taxSum = round2(totals.cgst + totals.sgst + totals.igst + totals.cess);
  const inter = totals.igst > 0 || (!totals.cgst && !totals.sgst && !!placeOfSupply && placeOfSupply !== business.gstState);
  const extras = (extra ?? []).filter((x) => x.amount !== 0);
  const grand = round2(totals.total + (freight ?? 0) + extras.reduce((s, x) => s + x.amount, 0));
  const legal = business.legalName || business.businessName;
  const logo = isImageDataUrl(p.images?.logo) ? p.images!.logo : null;
  const signature = isImageDataUrl(p.images?.signature) ? p.images!.signature : null;
  const bank = p.showBank && (business.bankName || business.bankAccount) ? business : null;
  const upi = p.upi?.id
    ? {
        ...p.upi,
        link: upiLink({
          id: p.upi.id,
          name: p.upi.name,
          amount: grand,
          note: p.upi.note,
        }),
      }
    : null;
  return {
    sg,
    taxSum,
    inter,
    extras,
    grand,
    legal,
    logo,
    signature,
    bank,
    upi,
    summary: hsnSummary(lines),
    rc: p.reverseCharge ? " (RCM)" : "",
  };
}

type Figures = ReturnType<typeof figures>;

/** Reverse charge, export and SEZ wording that must be on the document. */
function LegalNotes({ p, f, className }: { p: TaxSheetProps; f: Figures; className?: string }) {
  const z = p.zeroRated;
  return (
    <>
      {p.reverseCharge && f.taxSum > 0 && (
        <p className={className} data-reverse-charge>
          <b>Tax payable on reverse charge basis: Yes.</b> GST of {money2(f.taxSum)} is payable by the recipient directly to the government and is not collected
          on this bill.
        </p>
      )}
      {z && (
        <p className={className} data-zero-rated>
          <b>
            {z.kind === "export" ? "Supply meant for export" : "Supply to SEZ unit or developer for authorised operations"}
            {z.lut ? " under LUT without payment of IGST" : " on payment of IGST"}.
          </b>
          {z.lut && z.lutNumber && (
            <>
              {" "}
              LUT ARN {z.lutNumber}
              {z.lutValidUpto ? `, valid up to ${z.lutValidUpto}` : ""}.
            </>
          )}
        </p>
      )}
    </>
  );
}

/** Bank details and UPI, so the client knows how to pay. */
function PayBlock({ f, compact }: { f: Figures; compact?: boolean }) {
  if (!f.bank && !f.upi) return null;
  const b = f.bank;
  return (
    <div className={cn(compact ? "mt-1" : "rounded-lg border border-neutral-300 p-2.5")} data-pay-block>
      <div className="text-[10px] font-semibold tracking-wider text-neutral-500 uppercase">Payment details</div>
      {b && (
        <div data-bank-details>
          {b.bankName && <div>Bank: {b.bankName}</div>}
          {b.bankAccount && <div>A/c no.: {b.bankAccount}</div>}
          {b.bankIfsc && <div>IFSC: {b.bankIfsc}</div>}
        </div>
      )}
      {f.upi && (
        <div data-upi>
          <div>
            Pay by UPI: <b>{f.upi.id}</b>
            {f.upi.name ? ` (${f.upi.name})` : ""}
          </div>
          <div className="break-all text-[10px] text-neutral-500" data-upi-link>
            {f.upi.link}
          </div>
          {/* UPI QR code goes here: it needs a QR code library (not installed), drawn from f.upi.link. */}
        </div>
      )}
    </div>
  );
}

export function TaxSheet(p: TaxSheetProps) {
  if (p.paper === "thermal") return <ThermalSheet p={p} f={figures(p)} />;
  const {
    business,
    title,
    subtitle,
    meta,
    partyLabel,
    party,
    placeOfSupply,
    reverseCharge,
    lines,
    totals,
    freight,
    chargesTax,
    einvoice,
    note,
    footer,
    leftSign,
    terms,
    signatory,
    copyLabel,
  } = p;
  const f = figures(p);
  const { sg, inter, extras, grand, legal, rc, summary } = f;
  const a5 = p.paper === "a5";
  const th = cn(
    "border border-neutral-300 bg-indigo-50 text-left font-semibold text-indigo-900 uppercase",
    a5 ? "px-1 py-0.5 text-[8px]" : "px-1.5 py-1 text-[10px]",
  );
  const td = cn("border border-neutral-300", a5 ? "px-1 py-0.5" : "px-1.5 py-1");
  const num = `${td} text-right tabular-nums`;
  const totalQty = lines.reduce((s, l) => s + l.quantity, 0);
  const tax = (l: { cgst: number; sgst: number; igst: number; cess: number }) => round2(l.cgst + l.sgst + l.igst + l.cess);
  return (
    <div
      data-sheet
      data-tax-sheet
      data-paper={a5 ? "a5" : "a4"}
      className={cn(
        "mx-auto w-full bg-white text-neutral-900 shadow-xl [color-scheme:light] print:max-w-none print:p-0 print:shadow-none",
        a5 ? "max-w-[148mm] p-[6mm] text-[9.5px] leading-snug" : "max-w-[210mm] p-[10mm] text-[12px]",
      )}
    >
      {copyLabel && (
        <div className="mb-1 text-right text-[10px] font-semibold tracking-wider text-neutral-600 uppercase" data-copy-label>
          {copyLabel}
        </div>
      )}
      <div className={cn("flex items-start justify-between border-b-2 border-indigo-600", a5 ? "gap-3 pb-2" : "gap-6 pb-3")}>
        <div className="flex items-start gap-3">
          {f.logo && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={f.logo} alt="" className={cn("w-auto object-contain", a5 ? "max-h-12 max-w-[28mm]" : "max-h-16 max-w-[40mm]")} data-print-logo />
          )}
          <div>
            <div className={cn("font-bold text-indigo-700", a5 ? "text-base" : "text-xl")}>{business.businessName}</div>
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
        </div>
        <div className="text-right">
          <div
            className={cn(
              "inline-block rounded-md bg-indigo-600 font-semibold tracking-wide text-white uppercase",
              a5 ? "px-2 py-0.5 text-[11px]" : "px-3 py-1 text-sm",
            )}
            data-sheet-title
          >
            {title}
          </div>
          {subtitle && (
            <div className="mt-1 text-[10px] text-neutral-500" data-sheet-subtitle>
              {subtitle}
            </div>
          )}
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

      <div className={cn("grid grid-cols-2", a5 ? "mt-2 gap-2" : "mt-3 gap-3")}>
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
          {einvoice?.irn && (
            <div className="text-[10px] text-neutral-500 print:hidden">Attach the signed QR code from the e-invoice portal (IRP) with this invoice.</div>
          )}
          {einvoice?.ackNo && (
            <div>
              Ack. no.: {einvoice.ackNo}
              {einvoice.ackDate ? `, ${einvoice.ackDate}` : ""}
            </div>
          )}
        </div>
      </div>

      <table className={cn("w-full border-collapse", a5 ? "mt-2" : "mt-3")}>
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

      <div className={cn("grid items-start", a5 ? "mt-2 grid-cols-[minmax(0,1fr)_12rem] gap-2" : "mt-3 grid-cols-[minmax(0,1fr)_16rem] gap-4")}>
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
                    <th className={`${th} text-right`}>{sg}</th>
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
              <dt>CGST{rc}</dt>
              <dd className="text-right" data-print-cgst>
                {money2(totals.cgst)}
              </dd>
            </>
          )}
          {totals.sgst > 0 && (
            <>
              <dt>
                {sg}
                {rc}
              </dt>
              <dd className="text-right">{money2(totals.sgst)}</dd>
            </>
          )}
          {totals.igst > 0 && (
            <>
              <dt>IGST{rc}</dt>
              <dd className="text-right" data-print-igst>
                {money2(totals.igst)}
              </dd>
            </>
          )}
          {totals.cess > 0 && (
            <>
              <dt>Cess{rc}</dt>
              <dd className="text-right">{money2(totals.cess)}</dd>
            </>
          )}
          {totals.roundOff !== 0 && (
            <>
              <dt>Round off</dt>
              <dd className="text-right" data-print-round-off>
                {money2(totals.roundOff)}
              </dd>
            </>
          )}
          {freight !== undefined && freight > 0 && (
            <>
              <dt>Freight</dt>
              <dd className="text-right">{money2(freight)}</dd>
            </>
          )}
          {extras.map((x) => (
            <Fragment key={x.label}>
              <dt>{x.label}</dt>
              <dd className="text-right" data-print-extra>
                {money2(x.amount)}
              </dd>
            </Fragment>
          ))}
          <dt className="border-t pt-1 font-bold">Grand total</dt>
          <dd className="border-t pt-1 text-right font-bold" data-print-total>
            {money2(grand)}
          </dd>
        </dl>
      </div>

      <p className="mt-2" data-amount-words>
        <b>Amount in words:</b> {amountInWords(grand)}
      </p>
      <LegalNotes p={p} f={f} className="mt-1" />
      {note && (
        <p className="mt-1">
          <b>Note:</b> {note}
        </p>
      )}
      {(f.bank || f.upi || terms) && (
        <div className={cn("grid items-start gap-3", a5 ? "mt-2" : "mt-3", (f.bank || f.upi) && terms ? "grid-cols-2" : "grid-cols-1")}>
          <PayBlock f={f} />
          {terms && (
            <div className="rounded-lg border border-neutral-300 p-2.5" data-print-terms>
              <div className="text-[10px] font-semibold tracking-wider text-neutral-500 uppercase">Terms and conditions</div>
              <div className="whitespace-pre-line">{terms}</div>
            </div>
          )}
        </div>
      )}
      <div className={cn("flex items-end justify-between gap-8", a5 ? "mt-6" : "mt-10")}>
        <div className={cn("border-t border-neutral-500 pt-1 text-center text-xs", a5 ? "w-40" : "w-56")}>{leftSign}</div>
        <div className={cn("text-center text-xs", a5 ? "w-40" : "w-56")} data-signatory>
          <div className="font-medium">For {legal}</div>
          {f.signature ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={f.signature} alt="" className={cn("mx-auto w-auto object-contain", a5 ? "my-1 max-h-8" : "my-1 max-h-12")} data-print-signature />
          ) : (
            <div className={a5 ? "h-6" : "h-10"} />
          )}
          <div className="border-t border-neutral-500 pt-1">
            {signatory ? (
              <>
                {signatory}
                <br />
              </>
            ) : null}
            Authorised signatory
          </div>
        </div>
      </div>
      {footer && <p className="mt-5 text-center text-xs text-neutral-500">{footer}</p>}
    </div>
  );
}

/**
 * An 80 mm thermal roll: one column, lines stacked, the tax summary short, and still everything a tax invoice must
 * show (rule 46): seller and buyer GSTIN, number, date, HSN, rate, taxable value, tax, total and amount in words.
 */
function ThermalSheet({ p, f }: { p: TaxSheetProps; f: Figures }) {
  const {
    business,
    title,
    subtitle,
    meta,
    partyLabel,
    party,
    placeOfSupply,
    reverseCharge,
    lines,
    totals,
    freight,
    chargesTax,
    einvoice,
    note,
    footer,
    terms,
    signatory,
    copyLabel,
  } = p;
  const code = party.stateCode ?? (party.gstin ? party.gstin.slice(0, 2) : null);
  const rule = <div className="my-1.5 border-t border-dashed border-neutral-500" />;
  const row = (k: React.ReactNode, v: React.ReactNode, attr?: Record<string, string>) => (
    <div className="flex justify-between gap-2">
      <span>{k}</span>
      <span className="text-right tabular-nums" {...attr}>
        {v}
      </span>
    </div>
  );
  return (
    <div
      data-sheet
      data-tax-sheet
      data-paper="thermal"
      className="mx-auto w-full max-w-[80mm] bg-white p-[3mm] font-mono text-[10.5px] leading-snug text-neutral-950 shadow-xl [color-scheme:light] print:max-w-none print:p-0 print:shadow-none"
    >
      {copyLabel && (
        <div className="text-center text-[9px] font-semibold uppercase" data-copy-label>
          {copyLabel}
        </div>
      )}
      <div className="text-center">
        {f.logo && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={f.logo} alt="" className="mx-auto mb-1 max-h-12 w-auto max-w-[40mm] object-contain grayscale" data-print-logo />
        )}
        <div className="text-[13px] font-bold">{business.businessName}</div>
        {f.legal !== business.businessName && <div>{f.legal}</div>}
        {business.address && <div>{business.address}</div>}
        {business.phone && <div>Ph: {business.phone}</div>}
        {business.gstin && <div className="font-semibold">GSTIN: {business.gstin}</div>}
        {business.gstState && (
          <div>
            State: {stateName(business.gstState)} ({business.gstState})
          </div>
        )}
      </div>
      {rule}
      <div className="text-center font-bold uppercase" data-sheet-title>
        {title}
      </div>
      {subtitle && (
        <div className="text-center text-[9px]" data-sheet-subtitle>
          {subtitle}
        </div>
      )}
      {meta.map(([k, v]) => (
        <Fragment key={k}>{row(k, v)}</Fragment>
      ))}
      {rule}
      <div>
        {partyLabel}: <b>{party.name}</b>
      </div>
      <div>GSTIN: {party.gstin || "Unregistered"}</div>
      {code && (
        <div>
          State: {stateName(code)} ({code})
        </div>
      )}
      <div>Place of supply: {placeOfSupply ? `${stateName(placeOfSupply)} (${placeOfSupply})` : "-"}</div>
      <div>Reverse charge: {reverseCharge ? "Yes" : "No"}</div>
      {einvoice?.ewayBillNo && <div>E-way bill: {einvoice.ewayBillNo}</div>}
      {einvoice?.irn && <div className="break-all">IRN: {einvoice.irn}</div>}
      {rule}
      <div data-thermal-lines>
        {lines.map((l, i) => {
          const t = round2(l.cgst + l.sgst + l.igst + l.cess);
          return (
            <div key={i} className="mb-1">
              <div className="font-semibold">
                {i + 1}. {l.name}
              </div>
              {row(
                <>
                  HSN {l.hsn ?? "-"}, {qty(l.quantity)} {l.unit} x {money2(l.rate)}
                </>,
                money2(l.taxable),
              )}
              {chargesTax && row(<>GST {l.gstRate}%</>, money2(t))}
            </div>
          );
        })}
      </div>
      {rule}
      {row("Taxable value", money2(totals.taxable))}
      {totals.cgst > 0 && row(`CGST${f.rc}`, money2(totals.cgst), { "data-print-cgst": "" })}
      {totals.sgst > 0 && row(`${f.sg}${f.rc}`, money2(totals.sgst))}
      {totals.igst > 0 && row(`IGST${f.rc}`, money2(totals.igst), { "data-print-igst": "" })}
      {totals.cess > 0 && row(`Cess${f.rc}`, money2(totals.cess))}
      {totals.roundOff !== 0 &&
        row("Round off", money2(totals.roundOff), {
          "data-print-round-off": "",
        })}
      {freight !== undefined && freight > 0 && row("Freight", money2(freight))}
      {f.extras.map((x) => (
        <Fragment key={x.label}>{row(x.label, money2(x.amount), { "data-print-extra": "" })}</Fragment>
      ))}
      <div className="mt-0.5 flex justify-between gap-2 border-t border-neutral-800 pt-0.5 text-[12px] font-bold">
        <span>TOTAL</span>
        <span className="tabular-nums" data-print-total>
          {money2(f.grand)}
        </span>
      </div>
      <div className="mt-1" data-amount-words>
        {amountInWords(f.grand)}
      </div>
      {chargesTax ? (
        <div className="mt-1" data-hsn-summary>
          {f.summary.map((g) => (
            <Fragment key={`${g.hsn}-${g.rate}`}>
              {row(
                <>
                  {g.hsn} @{g.rate}% on {money2(g.taxable)}
                </>,
                money2(round2(g.cgst + g.sgst + g.igst + g.cess)),
              )}
            </Fragment>
          ))}
        </div>
      ) : (
        <div className="mt-1">
          {business.gstScheme === "COMPOSITION" ? "Composition taxable person, not eligible to collect tax on supplies." : "No GST is charged on this bill."}
        </div>
      )}
      <LegalNotes p={p} f={f} className="mt-1" />
      {note && <div className="mt-1">Note: {note}</div>}
      {(f.bank || f.upi) && (
        <>
          {rule}
          <PayBlock f={f} compact />
        </>
      )}
      {terms && (
        <>
          {rule}
          <div className="whitespace-pre-line text-[9px]" data-print-terms>
            {terms}
          </div>
        </>
      )}
      {rule}
      <div className="text-center" data-signatory>
        <div>For {f.legal}</div>
        {f.signature ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={f.signature} alt="" className="mx-auto my-1 max-h-10 w-auto object-contain grayscale" data-print-signature />
        ) : (
          <div className="h-8" />
        )}
        <div>{signatory ? `${signatory}, ` : ""}Authorised signatory</div>
      </div>
      {footer && <div className="mt-2 text-center text-[9px]">{footer}</div>}
    </div>
  );
}
