import { Field } from "@/components/forms/fields";
import { Input } from "@/components/ui/input";

type Dec = string | number | { toString(): string } | null | undefined;
const n = (v: Dec) => Number(String(v ?? 0)) || 0;

/** TCS on a sale: a rate on the invoice total. Off unless the business collects TCS. */
export function SaleTcsField({ row }: { row?: { tcs?: Dec; tcsRate?: Dec } | null }) {
  const rate = n(row?.tcsRate);
  return (
    <details className="group rounded-xl border border-dashed p-3 sm:col-span-2" open={rate > 0} data-tcs>
      <summary className="cursor-pointer text-sm text-muted-foreground">TCS (tax collected at source)</summary>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Field label="TCS rate (%)" htmlFor="f-tcsRate" hint="On the invoice total; the client pays it with the bill">
          <Input id="f-tcsRate" name="tcsRate" type="number" step="0.001" min="0" max="20" defaultValue={rate ? String(rate) : ""} placeholder="0" />
        </Field>
        {n(row?.tcs) > 0 && <p className="self-end pb-2 text-sm text-muted-foreground">Saved TCS: ₹{n(row?.tcs).toFixed(2)}</p>}
      </div>
    </details>
  );
}

/** TDS we deduct on a purchase: a typed amount, or 194Q worked out on the year's purchases from the supplier. */
export function PurchaseTdsField({ row }: { row?: { tds?: Dec; tdsRate?: Dec } | null }) {
  const tds = n(row?.tds);
  const auto = tds > 0 && n(row?.tdsRate) > 0;
  return (
    <details className="group rounded-xl border border-dashed p-3 sm:col-span-2" open={tds > 0} data-purchase-tds>
      <summary className="cursor-pointer text-sm text-muted-foreground">TDS we deduct (income tax)</summary>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="flex items-start gap-2 text-sm sm:col-span-2">
          <input type="checkbox" name="tds194q" defaultChecked={auto} className="mt-0.5 size-4 accent-[var(--primary)]" />
          <span>
            Deduct TDS under 194Q
            <span className="block text-xs text-muted-foreground">0.1% on this year&apos;s purchases from the supplier above ₹50 lakh (for buyers with turnover above ₹10 crore)</span>
          </span>
        </label>
        <Field label="Or TDS amount (₹)" htmlFor="f-tdsAmount" hint="A typed amount is used as it is">
          <Input id="f-tdsAmount" name="tdsAmount" type="number" step="0.01" min="0" defaultValue={tds && !auto ? String(tds) : ""} placeholder="0" />
        </Field>
        {tds > 0 && <p className="self-end pb-2 text-sm text-muted-foreground">Saved TDS: ₹{tds.toFixed(2)}</p>}
      </div>
    </details>
  );
}
