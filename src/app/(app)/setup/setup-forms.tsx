"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/components/forms/fields";
import { FancySelect } from "@/components/forms/fancy-select";
import { STATE_OPTIONS } from "@/components/forms/gst-fields";
import { useFormAction } from "@/components/forms/use-form-action";
import { saveBusinessSettings } from "@/app/actions";
import { financialYear, formatInvoiceNo, isValidGstin, normaliseGstin, stateFromGstin } from "@/lib/gst";
import { cn } from "@/lib/utils";

// The three settings steps of the setup wizard (/setup). Each saves through saveBusinessSettings, which only touches the
// fields the form sends, then moves on to the next step.

const SCHEMES = [
  { value: "REGULAR", label: "Registered, regular (charges GST)" },
  { value: "COMPOSITION", label: "Registered, composition (bill of supply)" },
  { value: "UNREGISTERED", label: "Not registered for GST" },
];

function useStepForm(next: string) {
  const router = useRouter();
  return useFormAction(saveBusinessSettings, () => router.push(next));
}

/** Back, Skip and Save: shared by every step. */
export function StepButtons({ back, skip, pending, saveLabel = "Save and continue" }: { back?: string; skip?: string; pending?: boolean; saveLabel?: string | null }) {
  return (
    <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
      {saveLabel && (
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : saveLabel}
        </Button>
      )}
      {skip && (
        <Link href={skip} className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline" data-setup-skip>
          Skip for now
        </Link>
      )}
      {back && (
        <Link href={back} className="ml-auto text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
          Back
        </Link>
      )}
    </div>
  );
}

function ErrorLine({ error }: { error: string | null }) {
  if (!error) return null;
  return (
    <p role="alert" className="text-sm text-red-600 sm:col-span-2 dark:text-red-400">
      {error}
    </p>
  );
}

export type SetupValues = {
  businessName: string;
  legalName: string;
  gstScheme: string;
  gstin: string;
  gstState: string;
  pan: string;
  address: string;
  pincode: string;
  phone: string;
  email: string;
  invoicePrefix: string;
  roundOff: string;
  invoiceFooter: string;
  bankName: string;
  bankAccount: string;
  bankIfsc: string;
};

export function SetupBusinessForm({ values, trips, next, skip }: { values: SetupValues; trips: boolean; next: string; skip: string }) {
  const { onSubmit, pending, error } = useStepForm(next);
  const [scheme, setScheme] = useState(values.gstScheme || "UNREGISTERED");
  const [gstin, setGstin] = useState(values.gstin);
  const [state, setState] = useState(values.gstState);
  const [pan, setPan] = useState(values.pan);
  const g = normaliseGstin(gstin);
  const check = g.length === 15 ? (isValidGstin(g) ? "ok" : "bad") : null;
  const registered = scheme !== "UNREGISTERED";

  function onGstin(v: string) {
    setGstin(v.toUpperCase());
    const n = normaliseGstin(v);
    if (isValidGstin(n)) {
      setState(stateFromGstin(n) ?? "");
      setPan(n.slice(2, 12));
      if (scheme === "UNREGISTERED") setScheme("REGULAR");
    }
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-2" noValidate data-setup-form="business">
      {/* the business details form also carries the trips switch: keep it as it is */}
      {trips && <input type="hidden" name="trips" value="on" />}
      <Field label="Business name" required htmlFor="s-businessName" hint="As customers know you. Printed on every invoice.">
        <Input id="s-businessName" name="businessName" defaultValue={values.businessName} required />
      </Field>
      <Field label="Legal name (as on the GST certificate)" htmlFor="s-legalName">
        <Input id="s-legalName" name="legalName" defaultValue={values.legalName} />
      </Field>
      <Field label="GST registration" htmlFor="s-gstScheme">
        <FancySelect id="s-gstScheme" name="gstScheme" options={SCHEMES} value={scheme} onValueChange={(v) => setScheme(v || "UNREGISTERED")} />
      </Field>
      <Field label="GSTIN" htmlFor="s-gstin" required={registered} hint={check === "ok" ? "Valid. State and PAN filled in from it." : check === "bad" ? "This GSTIN is not valid. Check the 15 characters." : "15 characters, for example 24ABCDE1234F1Z5"}>
        <Input
          id="s-gstin"
          name="gstin"
          value={gstin}
          onChange={(e) => onGstin(e.target.value)}
          maxLength={15}
          autoComplete="off"
          spellCheck={false}
          aria-invalid={check === "bad" || undefined}
          className={cn("font-mono tracking-wide uppercase", check === "bad" && "border-destructive")}
          data-gstin-check={check ?? undefined}
        />
      </Field>
      <Field label="State" htmlFor="s-gstState" hint="Sales inside your state get CGST and SGST, others IGST">
        <FancySelect id="s-gstState" name="gstState" options={STATE_OPTIONS} value={state} onValueChange={setState} placeholder="Choose state…" />
      </Field>
      <Field label="PAN" htmlFor="s-pan">
        <Input id="s-pan" name="pan" value={pan} onChange={(e) => setPan(e.target.value.toUpperCase())} maxLength={10} className="font-mono uppercase" />
      </Field>
      <Field label="Address" full htmlFor="s-address">
        <Input id="s-address" name="address" defaultValue={values.address} />
      </Field>
      <Field label="PIN code" htmlFor="s-pincode">
        <Input id="s-pincode" name="pincode" inputMode="numeric" maxLength={6} defaultValue={values.pincode} />
      </Field>
      <Field label="Phone" htmlFor="s-phone">
        <Input id="s-phone" name="phone" inputMode="tel" defaultValue={values.phone} />
      </Field>
      <Field label="Email" full htmlFor="s-email">
        <Input id="s-email" name="email" type="email" defaultValue={values.email} />
      </Field>
      <ErrorLine error={error} />
      <StepButtons skip={skip} pending={pending} />
    </form>
  );
}

export function SetupInvoiceForm({ values, next, back, skip }: { values: SetupValues; next: string; back: string; skip: string }) {
  const { onSubmit, pending, error } = useStepForm(next);
  const [prefix, setPrefix] = useState(values.invoicePrefix || "INV");
  return (
    <form onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-2" noValidate data-setup-form="invoice">
      <Field label="Invoice number prefix" htmlFor="s-invoicePrefix" hint={`Your invoices will be numbered ${formatInvoiceNo(prefix || "INV", financialYear(new Date()), 1)}, ${formatInvoiceNo(prefix || "INV", financialYear(new Date()), 2)} ... and start again each financial year.`}>
        <Input id="s-invoicePrefix" name="invoicePrefix" value={prefix} onChange={(e) => setPrefix(e.target.value.toUpperCase())} maxLength={6} className="uppercase" />
      </Field>
      {/* the checkbox comes first: an unticked box sends only the hidden "false" */}
      <div className="grid content-start gap-2 pt-6">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="roundOff" value="true" defaultChecked={values.roundOff !== "false"} className="size-4 accent-[var(--primary)]" />
          <input type="hidden" name="roundOff" value="false" />
          Round bill totals to whole rupees
        </label>
      </div>
      <Field label="Terms printed on invoices" full htmlFor="s-invoiceFooter" hint="For example: Goods once sold will not be taken back. Subject to Surat jurisdiction.">
        <Textarea id="s-invoiceFooter" name="invoiceFooter" rows={3} defaultValue={values.invoiceFooter} />
      </Field>
      <ErrorLine error={error} />
      <StepButtons back={back} skip={skip} pending={pending} />
    </form>
  );
}

export function SetupBankForm({ values, next, back, skip }: { values: SetupValues; next: string; back: string; skip: string }) {
  const { onSubmit, pending, error } = useStepForm(next);
  return (
    <form onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-2" noValidate data-setup-form="bank">
      <Field label="Bank name" htmlFor="s-bankName">
        <Input id="s-bankName" name="bankName" defaultValue={values.bankName} />
      </Field>
      <Field label="Account number" htmlFor="s-bankAccount">
        <Input id="s-bankAccount" name="bankAccount" inputMode="numeric" defaultValue={values.bankAccount} />
      </Field>
      <Field label="IFSC" htmlFor="s-bankIfsc" hint="11 characters, for example SBIN0001234">
        <Input id="s-bankIfsc" name="bankIfsc" maxLength={11} defaultValue={values.bankIfsc} className="uppercase" />
      </Field>
      <ErrorLine error={error} />
      <StepButtons back={back} skip={skip} pending={pending} />
    </form>
  );
}
