"use client";

import { useEffect, useRef, useState } from "react";
import { Field } from "@/components/forms/fields";
import { FancySelect } from "@/components/forms/fancy-select";
import { Input } from "@/components/ui/input";
import { GST_RATES, GST_STATES } from "@/lib/gst";
import { advanceTax } from "@/lib/advances";
import { TDS_SECTIONS } from "@/lib/tds";
import { money2 } from "@/lib/money";

type Dec = string | number | { toString(): string } | null | undefined;
const n = (v: Dec) => Number(String(v ?? 0)) || 0;

export type PaymentTaxRow = {
  tds: Dec;
  tdsSection: string | null;
  advance: boolean;
  advanceGstRate: Dec;
  placeOfSupply: string | null;
  adjustedOutgoingId: number | null;
};

/** The amount typed in the same form, kept up to date for the live tax preview. */
function useFormAmount(ref: React.RefObject<HTMLElement | null>): number {
  const [amount, setAmount] = useState(0);
  useEffect(() => {
    const form = ref.current?.closest("form");
    if (!form) return;
    const read = () => {
      const el = form.elements.namedItem("amount");
      setAmount(el instanceof HTMLInputElement ? Number(el.value) || 0 : 0);
    };
    read();
    form.addEventListener("input", read);
    return () => form.removeEventListener("input", read);
  }, [ref]);
  return amount;
}

/**
 * TDS on a payment, and (for money received) GST on an advance for services. Advances for goods carry no GST
 * (Notification 66/2017-Central Tax), so the switch is off by default.
 */
export function PaymentTaxFields({
  direction,
  businessState,
  gstRegistered,
  invoices,
  row,
}: {
  direction: "IN" | "OUT";
  businessState: string | null;
  gstRegistered: boolean;
  /** this party's invoices, to adjust a saved advance against (edit only) */
  invoices?: { id: number; label: string }[];
  row?: PaymentTaxRow | null;
}) {
  const isIn = direction === "IN";
  const ref = useRef<HTMLFieldSetElement>(null);
  const amount = useFormAmount(ref);
  const [advance, setAdvance] = useState(!!row?.advance);
  const [rate, setRate] = useState(row && n(row.advanceGstRate) > 0 ? String(n(row.advanceGstRate)) : "18");
  const [pos, setPos] = useState(row?.placeOfSupply ?? businessState ?? "");
  const inter = !!businessState && !!pos && pos !== businessState;
  const t = advanceTax(amount, Number(rate), inter);
  const states = Object.entries(GST_STATES)
    .filter(([code]) => code !== "00" && code !== "96" && code !== "97" && code !== "99")
    .map(([code, name]) => ({ value: code, label: `${code} - ${name}` }));

  return (
    <fieldset ref={ref} className="grid gap-3 rounded-xl border border-dashed p-3 sm:col-span-2 sm:grid-cols-2" data-payment-tax>
      <legend className="px-1 text-xs text-muted-foreground">{isIn ? "TDS and advance" : "TDS"}</legend>
      <Field label={isIn ? "TDS deducted by the client (₹)" : "TDS we deducted (₹)"} htmlFor="f-tds" hint="The party is settled for the amount plus this TDS">
        <Input id="f-tds" name="tds" type="number" step="0.01" min="0" defaultValue={n(row?.tds) ? String(n(row?.tds)) : ""} placeholder="0" />
      </Field>
      <Field label="TDS section" htmlFor="f-tdsSection">
        <FancySelect
          id="f-tdsSection"
          name="tdsSection"
          ariaLabel="TDS section"
          options={[{ value: "", label: "None" }, ...TDS_SECTIONS.map((s) => ({ value: s.value, label: s.label }))]}
          defaultValue={row?.tdsSection ?? ""}
        />
      </Field>
      {isIn && gstRegistered && (
        <>
          <label className="flex items-start gap-2 text-sm sm:col-span-2">
            <input
              type="checkbox"
              name="advance"
              checked={advance}
              onChange={(e) => setAdvance(e.target.checked)}
              className="mt-0.5 size-4 accent-[var(--primary)]"
              data-advance
            />
            <span>
              Advance for services, before the invoice (GST is payable on it now)
              <span className="block text-xs text-muted-foreground">Advances for goods carry no GST: leave this off for them.</span>
            </span>
          </label>
          {advance && (
            <>
              <Field label="GST rate" htmlFor="f-advanceGstRate">
                <FancySelect
                  id="f-advanceGstRate"
                  name="advanceGstRate"
                  ariaLabel="GST rate"
                  options={GST_RATES.filter((r) => r > 0).map((r) => ({ value: String(r), label: `${r}%` }))}
                  value={rate}
                  onValueChange={setRate}
                />
              </Field>
              <Field label="Place of supply" htmlFor="f-placeOfSupply">
                <FancySelect id="f-placeOfSupply" name="placeOfSupply" ariaLabel="Place of supply" options={states} value={pos} onValueChange={setPos} />
              </Field>
              <p className="text-xs text-muted-foreground sm:col-span-2" data-advance-tax>
                Taxable {money2(t.taxable)}
                {inter ? ` · IGST ${money2(t.igst)}` : ` · CGST ${money2(t.cgst)} · SGST ${money2(t.sgst)}`} (included in the amount)
              </p>
              {invoices && invoices.length > 0 && (
                <Field label="Adjusted against invoice" htmlFor="f-adjustedOutgoingId" hint="Pick the invoice once it is raised" full>
                  <FancySelect
                    id="f-adjustedOutgoingId"
                    name="adjustedOutgoingId"
                    ariaLabel="Adjusted against invoice"
                    options={[{ value: "", label: "Not adjusted yet" }, ...invoices.map((i) => ({ value: String(i.id), label: i.label }))]}
                    defaultValue={row?.adjustedOutgoingId ? String(row.adjustedOutgoingId) : ""}
                  />
                </Field>
              )}
            </>
          )}
        </>
      )}
    </fieldset>
  );
}
