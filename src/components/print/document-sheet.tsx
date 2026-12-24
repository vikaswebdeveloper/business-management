import { amountInWords, money2, qty } from "@/lib/money";
import type { Business } from "@/lib/queries";

export type PartyInfo = {
  name: string;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  phone?: string | null;
};

function Header({
  business,
  title,
  meta,
}: {
  business: Business;
  title: string;
  meta: [string, string][];
}) {
  return (
    <div className="flex items-start justify-between gap-6 border-b-2 border-indigo-600 pb-4">
      <div>
        <div className="text-xl font-bold text-indigo-700">
          {business.businessName}
        </div>
        {business.address && <div className="mt-0.5">{business.address}</div>}
        {(business.phone || business.email) && (
          <div>
            {[business.phone, business.email].filter(Boolean).join(" · ")}
          </div>
        )}
        {business.gstin && <div>GSTIN: {business.gstin}</div>}
      </div>
      <div className="text-right">
        <div className="inline-block rounded-md bg-indigo-600 px-3 py-1 text-sm font-semibold tracking-wide text-white uppercase">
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
  );
}

function PartyBox({ label, party }: { label: string; party: PartyInfo }) {
  return (
    <div className="mt-4 rounded-lg border border-neutral-300 p-3">
      <div className="text-[10px] font-semibold tracking-wider text-neutral-500 uppercase">
        {label}
      </div>
      <div className="mt-0.5 text-base font-semibold">{party.name}</div>
      {party.address && <div>{party.address}</div>}
      {(party.city || party.state) && (
        <div>{[party.city, party.state].filter(Boolean).join(", ")}</div>
      )}
      {party.phone && <div>Phone: {party.phone}</div>}
    </div>
  );
}

export type SheetLine = {
  name: string;
  unit: string;
  quantity: unknown;
  rate: unknown;
  amount: unknown;
};

export function DocumentSheet({
  business,
  title,
  meta,
  partyLabel,
  party,
  lines,
  subtotal,
  freight,
  total,
  note,
  footer,
  leftSign,
  rightSign,
}: {
  business: Business;
  title: string;
  meta: [string, string][];
  partyLabel: string;
  party: PartyInfo;
  lines: SheetLine[];
  subtotal: number;
  freight?: number;
  total: number;
  note?: string | null;
  footer?: string | null;
  leftSign: string;
  rightSign: string;
}) {
  const totalQty = lines.reduce((s, l) => s + Number(l.quantity), 0);
  const th =
    "border border-neutral-300 bg-indigo-50 px-2 py-1.5 text-left text-xs font-semibold text-indigo-900 uppercase";
  const td = "border border-neutral-300 px-2 py-1.5";
  return (
    <div
      data-sheet
      className="mx-auto w-full max-w-[210mm] bg-white p-[12mm] text-[13px] text-neutral-900 shadow-xl print:max-w-none print:p-0 print:shadow-none"
    >
      <Header business={business} title={title} meta={meta} />
      <PartyBox label={partyLabel} party={party} />
      <table className="mt-4 w-full border-collapse">
        <thead>
          <tr>
            <th className={`${th} w-8`}>#</th>
            <th className={th}>Item</th>
            <th className={`${th} text-right`}>Quantity</th>
            <th className={`${th} text-right`}>Rate</th>
            <th className={`${th} text-right`}>Amount</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((l, i) => (
            <tr key={i}>
              <td className={td}>{i + 1}</td>
              <td className={td}>{l.name}</td>
              <td className={`${td} text-right tabular-nums`}>
                {qty(l.quantity as number)} {l.unit}
              </td>
              <td className={`${td} text-right tabular-nums`}>
                {money2(l.rate as number)}
              </td>
              <td className={`${td} text-right tabular-nums`}>
                {money2(l.amount as number)}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td className={td} colSpan={2}>
              <b>Total quantity</b>
            </td>
            <td className={`${td} text-right tabular-nums`}>{qty(totalQty)}</td>
            <td className={`${td} text-right`}>Subtotal</td>
            <td className={`${td} text-right tabular-nums`}>
              {money2(subtotal)}
            </td>
          </tr>
          {freight !== undefined && (
            <tr>
              <td className={td} colSpan={4}>
                <span className="float-right">Freight</span>
              </td>
              <td className={`${td} text-right tabular-nums`}>
                {money2(freight)}
              </td>
            </tr>
          )}
          <tr>
            <td
              className={`${td} bg-indigo-50 text-right font-bold`}
              colSpan={4}
            >
              Grand total
            </td>
            <td
              className={`${td} bg-indigo-50 text-right font-bold tabular-nums`}
            >
              {money2(total)}
            </td>
          </tr>
        </tfoot>
      </table>
      <p className="mt-3">
        <b>Amount in words:</b> {amountInWords(total)}
      </p>
      {note && (
        <p className="mt-1">
          <b>Note:</b> {note}
        </p>
      )}
      <div className="mt-16 flex justify-between gap-8">
        <div className="w-56 border-t border-neutral-500 pt-1 text-center text-xs">
          {leftSign}
        </div>
        <div className="w-56 border-t border-neutral-500 pt-1 text-center text-xs">
          {rightSign}
        </div>
      </div>
      {footer && (
        <p className="mt-6 text-center text-xs text-neutral-500">{footer}</p>
      )}
    </div>
  );
}

export type StatementRow = {
  date: string;
  particulars: string;
  debit: number;
  credit: number;
  balance: number;
};

export function StatementSheet({
  business,
  isClient,
  party,
  asOn,
  summary,
  rows,
  totals,
}: {
  business: Business;
  isClient: boolean;
  party: PartyInfo;
  asOn: string;
  summary: { opening: number; billed: number; paid: number; balance: number };
  rows: StatementRow[];
  totals: { debit: number; credit: number; balance: number };
}) {
  const th =
    "border border-neutral-300 bg-indigo-50 px-2 py-1.5 text-xs font-semibold text-indigo-900 uppercase";
  const td = "border border-neutral-300 px-2 py-1.5";
  const box = (k: string, v: number) => (
    <div className="rounded-lg border border-neutral-300 p-2">
      <div className="text-[10px] font-semibold tracking-wider text-neutral-500 uppercase">
        {k}
      </div>
      <div className="mt-0.5 text-base font-semibold tabular-nums">
        {money2(v)}
      </div>
    </div>
  );
  return (
    <div
      data-sheet
      className="mx-auto w-full max-w-[210mm] bg-white p-[12mm] text-[13px] text-neutral-900 shadow-xl print:max-w-none print:p-0 print:shadow-none"
    >
      <Header
        business={business}
        title="Account statement"
        meta={[["As on", asOn]]}
      />
      <PartyBox label={isClient ? "Client" : "Supplier"} party={party} />
      <div className="mt-4 grid grid-cols-4 gap-2">
        {box("Opening", summary.opening)}
        {box(isClient ? "Billed" : "Purchased", summary.billed)}
        {box(isClient ? "Received" : "Paid", summary.paid)}
        {box(isClient ? "Balance due" : "Balance payable", summary.balance)}
      </div>
      <table className="mt-4 w-full border-collapse">
        <thead>
          <tr>
            <th className={`${th} text-left`}>Date</th>
            <th className={`${th} text-left`}>Particulars (HSN)</th>
            <th className={`${th} text-right`}>Debit</th>
            <th className={`${th} text-right`}>Credit</th>
            <th className={`${th} text-right`}>Balance</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td className={td} />
            <td className={td}>Opening balance</td>
            <td className={td} />
            <td className={td} />
            <td className={`${td} text-right tabular-nums`}>
              {money2(summary.opening)}
            </td>
          </tr>
          {rows.map((r, i) => (
            <tr key={i}>
              <td className={`${td} whitespace-nowrap`}>{r.date}</td>
              <td className={td}>{r.particulars}</td>
              <td className={`${td} text-right tabular-nums`}>
                {r.debit ? money2(r.debit) : ""}
              </td>
              <td className={`${td} text-right tabular-nums`}>
                {r.credit ? money2(r.credit) : ""}
              </td>
              <td className={`${td} text-right tabular-nums`}>
                {money2(r.balance)}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td className={`${td} bg-indigo-50 font-bold`} colSpan={2}>
              Closing totals
            </td>
            <td
              className={`${td} bg-indigo-50 text-right font-bold tabular-nums`}
            >
              {money2(totals.debit)}
            </td>
            <td
              className={`${td} bg-indigo-50 text-right font-bold tabular-nums`}
            >
              {money2(totals.credit)}
            </td>
            <td
              className={`${td} bg-indigo-50 text-right font-bold tabular-nums`}
            >
              {money2(totals.balance)}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
