"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/components/forms/fields";
import { BusinessGstFields, type BusinessGstValues } from "@/components/forms/gst-fields";
import { useFormAction } from "@/components/forms/use-form-action";
import { saveBusinessSettings } from "@/app/actions";
import { addOption } from "@/app/actions";

export function BusinessForm({
  values,
  trips,
}: {
  trips: boolean;
  values: { businessName: string; address: string; phone: string; email: string; invoiceFooter: string; whatsappTemplate: string; lutNumber?: string; lutValidUpto?: string } & BusinessGstValues;
}) {
  const [saved, setSaved] = useState(false);
  const { onSubmit, pending, error, setError } = useFormAction(saveBusinessSettings, () => {
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  });
  return (
    <form
      onSubmit={(e) => {
        setSaved(false);
        setError(null);
        onSubmit(e);
      }}
      className="grid gap-4 sm:grid-cols-2"
      noValidate
    >
      <Field label="Business name" required htmlFor="b-businessName">
        <Input id="b-businessName" name="businessName" defaultValue={values.businessName} />
      </Field>
      <Field label="Phone" htmlFor="b-phone">
        <Input id="b-phone" name="phone" defaultValue={values.phone} />
      </Field>
      <Field label="Address" full htmlFor="b-address">
        <Input id="b-address" name="address" defaultValue={values.address} />
      </Field>
      <Field label="Email" htmlFor="b-email">
        <Input id="b-email" name="email" type="email" defaultValue={values.email} />
      </Field>
      <section className="grid gap-3 rounded-lg border p-4 sm:col-span-2" aria-labelledby="gst-heading">
        <div>
          <h2 id="gst-heading" className="text-sm font-semibold">GST</h2>
          <p className="text-xs text-muted-foreground">Used on tax invoices and for working out CGST, SGST and IGST.</p>
        </div>
        <BusinessGstFields values={values} />
        <div className="grid gap-4 sm:grid-cols-2" data-lut-settings>
          <Field label="LUT number (ARN)" htmlFor="b-lutNumber" hint="Letter of undertaking for exports and SEZ sales without IGST. Printed on those invoices.">
            <Input id="b-lutNumber" name="lutNumber" defaultValue={values.lutNumber ?? ""} maxLength={20} className="font-mono uppercase" />
          </Field>
          <Field label="LUT valid up to" htmlFor="b-lutValidUpto" hint="A LUT is filed for each financial year (usually till 31 March).">
            <Input id="b-lutValidUpto" name="lutValidUpto" type="date" defaultValue={values.lutValidUpto ?? ""} />
          </Field>
        </div>
      </section>
      <Field label="Footer / terms on invoices" full htmlFor="b-invoiceFooter">
        <Textarea id="b-invoiceFooter" name="invoiceFooter" rows={2} defaultValue={values.invoiceFooter} />
      </Field>
      <Field
        label="WhatsApp payment reminder"
        full
        htmlFor="b-whatsappTemplate"
        hint="You can use {name} {amount} {overdue} {business} {date}"
      >
        <Textarea id="b-whatsappTemplate" name="whatsappTemplate" rows={4} defaultValue={values.whatsappTemplate} />
      </Field>
      <label className="flex items-start gap-3 rounded-lg border p-3 sm:col-span-2">
        <input type="checkbox" name="trips" defaultChecked={trips} className="mt-0.5 size-4 accent-[var(--primary)]" />
        <span>
          <span className="block text-sm font-medium">Record trips</span>
          <span className="block text-xs text-muted-foreground">
            Adds vehicle number, driver and from / to places to purchases and sales, and a Trips page. Useful if you deliver or transport goods yourself.
          </span>
        </span>
      </label>
      {error && (
        <p role="alert" className="text-sm text-red-600 sm:col-span-2 dark:text-red-400">
          {error}
        </p>
      )}
      <div className="flex items-center gap-3 sm:col-span-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save details"}
        </Button>
        {saved && (
          <span role="status" className="text-sm text-emerald-600 dark:text-emerald-400">
            Saved
          </span>
        )}
      </div>
    </form>
  );
}

export function AddOptionForm({ kind, singular }: { kind: string; singular: string }) {
  const { onSubmit, pending, error } = useFormAction(addOption, (form) => form.reset());
  return (
    <form onSubmit={onSubmit} className="mt-3" noValidate>
      <input type="hidden" name="kind" value={kind} />
      <div className="flex gap-2">
        <Input name="name" placeholder={`Add ${singular}…`} aria-label={`Add ${singular}`} autoComplete="off" />
        <Button type="submit" variant="secondary" disabled={pending}>
          Add
        </Button>
      </div>
      {error && (
        <p role="alert" className="mt-1 text-xs text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
    </form>
  );
}
