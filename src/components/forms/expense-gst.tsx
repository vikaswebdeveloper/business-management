"use client";

import { useState } from "react";
import { Field } from "@/components/forms/fields";
import { FancySelect } from "@/components/forms/fancy-select";
import { Input } from "@/components/ui/input";
import { GST_RATES } from "@/lib/gst";

type Dec = string | number | { toString(): string } | null | undefined;

/** Optional GST details of an expense bill (for input tax credit). The amount entered is the total including GST. */
export function ExpenseGstFields({
  row,
}: {
  row?: { supplierGstin: string | null; taxable: Dec; cgst: Dec; sgst: Dec; igst: Dec; itcEligible: boolean; amount: Dec } | null;
}) {
  const tax = row ? Number(String(row.cgst ?? 0)) + Number(String(row.sgst ?? 0)) + Number(String(row.igst ?? 0)) : 0;
  const taxable = row ? Number(String(row.taxable ?? 0)) : 0;
  const savedRate = taxable > 0 && tax > 0 ? Math.round((tax / taxable) * 1000) / 10 : 18;
  const [on, setOn] = useState(!!row && (tax > 0 || !!row.supplierGstin));
  return (
    <fieldset className="grid gap-3 rounded-xl border border-dashed p-3 sm:col-span-2 sm:grid-cols-2" data-expense-gst>
      <legend className="px-1 text-xs text-muted-foreground">GST bill</legend>
      <label className="flex items-center gap-2 text-sm sm:col-span-2">
        <input type="checkbox" name="gstBill" checked={on} onChange={(e) => setOn(e.target.checked)} className="size-4 accent-[var(--primary)]" />
        This bill has GST (the amount above includes it)
      </label>
      {on && (
        <>
          <Field label="Supplier's GSTIN" htmlFor="f-supplierGstin">
            <Input id="f-supplierGstin" name="supplierGstin" defaultValue={row?.supplierGstin ?? ""} maxLength={15} className="uppercase" placeholder="24ABCDE1234F1Z5" />
          </Field>
          <Field label="GST rate" htmlFor="f-gstRate">
            <FancySelect
              name="gstRate"
              options={GST_RATES.filter((r) => r > 0).map((r) => ({ value: String(r), label: `${r}%` }))}
              defaultValue={String(GST_RATES.includes(savedRate as (typeof GST_RATES)[number]) ? savedRate : 18)}
            />
          </Field>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="gstInterState" defaultChecked={!!row && Number(String(row.igst ?? 0)) > 0} className="size-4 accent-[var(--primary)]" />
            From another state (IGST)
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="itcEligible" defaultChecked={row ? row.itcEligible : true} className="size-4 accent-[var(--primary)]" />
            Claim input tax credit
          </label>
        </>
      )}
    </fieldset>
  );
}
