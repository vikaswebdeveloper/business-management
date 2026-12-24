"use client";

import { useState } from "react";
import { Check, X } from "lucide-react";
import { Field, TextField } from "@/components/forms/fields";
import { FancySelect } from "@/components/forms/fancy-select";
import { Input } from "@/components/ui/input";
import { GST_RATES, GST_STATES, PARTY_GST_TYPES, financialYear, formatInvoiceNo, isValidGstin, normaliseGstin, stateCodeOf, stateFromGstin } from "@/lib/gst";

import { cn } from "@/lib/utils";

type Dec = string | number | { toString(): string } | null | undefined;
const s = (v: Dec) => (v === null || v === undefined ? "" : String(v));

export const STATE_OPTIONS = Object.entries(GST_STATES)
  .sort((a, b) => a[1].localeCompare(b[1]))
  .map(([code, name]) => ({ value: code, label: `${name} (${code})` }));

export const RATE_OPTIONS = GST_RATES.map((r) => ({ value: String(r), label: r === 0 ? "0% (no GST)" : `${r}%` }));

export const TAXABILITY_OPTIONS = [
  { value: "TAXABLE", label: "Taxable" },
  { value: "EXEMPT", label: "Exempt" },
  { value: "NIL", label: "Nil rated" },
  { value: "NON_GST", label: "Non-GST supply" },
];

// ------------------------------------------------------------------ item

export type ItemGstRow = {
  hsn: string | null;
  gstRate: Dec;
  cessRate: Dec;
  taxability: string;
  rateIncludesTax: boolean;
  hsnDescription?: string | null;
  isService?: boolean;
  cessPerUnit?: Dec;
};

export function ItemGstFields({ row }: { row?: ItemGstRow | null }) {
  return (
    <>
      <TextField
        name="hsn"
        label="HSN / SAC code"
        defaultValue={row?.hsn}
        inputMode="numeric"
        placeholder="e.g. 8539"
        hint="4, 6 or 8 digits. SAC codes for services start with 99."
      />
      <TextField name="hsnDescription" label="HSN description" defaultValue={row?.hsnDescription} placeholder="e.g. Cotton woven fabric" hint="Shown in the HSN summary of the returns" />
      <Field label="GST rate" htmlFor="f-gstRate">
        <FancySelect name="gstRate" options={RATE_OPTIONS} defaultValue={row ? String(Number(s(row.gstRate))) : "18"} />
      </Field>
      <Field label="Taxability" htmlFor="f-taxability">
        <FancySelect name="taxability" options={TAXABILITY_OPTIONS} defaultValue={row?.taxability ?? "TAXABLE"} />
      </Field>
      <TextField name="cessRate" label="Cess (%)" type="number" step="0.01" inputMode="decimal" defaultValue={row && Number(s(row.cessRate)) ? s(row.cessRate) : ""} placeholder="0" />
      <TextField
        name="cessPerUnit"
        label="Cess per unit (₹)"
        type="number"
        step="0.01"
        inputMode="decimal"
        defaultValue={row && Number(s(row.cessPerUnit)) ? s(row.cessPerUnit) : ""}
        placeholder="0"
        hint="Fixed cess on each unit, on top of the cess percent"
      />
      <label className="flex items-start gap-2 text-sm sm:col-span-2">
        <input type="checkbox" name="isService" defaultChecked={!!row?.isService} className="mt-0.5 size-4 accent-[var(--primary)]" />
        <span>
          This is a service (SAC, no stock)
          <span className="block text-xs text-muted-foreground">For freight, labour or other services. Services have no stock or opening stock.</span>
        </span>
      </label>
      <label className="flex items-start gap-2 text-sm sm:col-span-2">
        <input type="checkbox" name="rateIncludesTax" defaultChecked={!!row?.rateIncludesTax} className="mt-0.5 size-4 accent-[var(--primary)]" />
        <span>
          Prices include GST
          <span className="block text-xs text-muted-foreground">Tick this if the selling and purchase prices above already include the tax.</span>
        </span>
      </label>
    </>
  );
}

// ------------------------------------------------------------------ GSTIN input with a live check

function GstinInput({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  const g = normaliseGstin(value);
  const state = g.length === 15 ? (isValidGstin(g) ? "ok" : "bad") : null;
  return (
    <div className="relative">
      <Input
        id={id}
        name="gstin"
        value={value}
        onChange={(e) => onChange(e.target.value.toUpperCase())}
        maxLength={15}
        autoComplete="off"
        spellCheck={false}
        placeholder="24ABCDE1234F1Z5"
        aria-invalid={state === "bad" || undefined}
        className={cn("pr-9 font-mono tracking-wide uppercase", state === "bad" && "border-destructive")}
      />
      {state && (
        <span
          data-gstin-check={state}
          className={cn("absolute inset-y-0 right-2.5 grid items-center", state === "ok" ? "text-emerald-600" : "text-destructive")}
          title={state === "ok" ? "Valid GSTIN" : "This GSTIN is not valid"}
        >
          {state === "ok" ? <Check className="size-4" /> : <X className="size-4" />}
        </span>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ party

export type PartyGstRow = { gstType: string; gstin: string | null; stateCode: string | null; state: string | null; pincode: string | null };

/**
 * GST type, GSTIN, state and PIN of a client or supplier. A valid GSTIN fills in the state by itself.
 * Also submits `state` (the state name) so lists and filters keep working.
 */
export function PartyGstFields({ row, defaultState = "" }: { row?: PartyGstRow | null; defaultState?: string }) {
  const [gstType, setGstType] = useState(row?.gstType ?? "UNREGISTERED");
  const [gstin, setGstin] = useState(row?.gstin ?? "");
  const [stateCode, setStateCode] = useState(row ? row.stateCode || stateCodeOf(row.state) : defaultState);
  const registered = gstType === "REGULAR" || gstType === "COMPOSITION" || gstType === "SEZ";

  function onGstin(v: string) {
    setGstin(v);
    const g = normaliseGstin(v);
    if (isValidGstin(g)) {
      setStateCode(stateFromGstin(g) ?? "");
      if (!registered) setGstType("REGULAR");
    }
  }

  return (
    <>
      <Field label="GST registration" htmlFor="f-gstType">
        <FancySelect name="gstType" options={PARTY_GST_TYPES} value={gstType} onValueChange={setGstType} />
      </Field>
      <Field label="GSTIN" htmlFor="f-gstin" required={registered} hint={registered ? "15 characters. The state is filled in from it." : "Leave empty for unregistered parties"}>
        <GstinInput id="f-gstin" value={gstin} onChange={onGstin} />
      </Field>
      <Field label="State" htmlFor="f-stateCode" hint="Decides CGST and SGST, or IGST">
        <FancySelect name="stateCode" options={STATE_OPTIONS} value={stateCode} onValueChange={setStateCode} placeholder="Choose state…" />
      </Field>
      <input type="hidden" name="state" value={stateCode ? (GST_STATES[stateCode] ?? "") : (row?.state ?? "")} />
      <TextField name="pincode" label="PIN code" inputMode="numeric" defaultValue={row?.pincode} placeholder="395002" />
    </>
  );
}

// ------------------------------------------------------------------ business

export type BusinessGstValues = {
  gstScheme: string;
  gstin: string;
  legalName: string;
  pan: string;
  gstState: string;
  pincode: string;
  invoicePrefix: string;
  roundOff: string;
  eInvoice: string;
  bankName: string;
  bankAccount: string;
  bankIfsc: string;
};

const SCHEMES = [
  { value: "REGULAR", label: "Regular (charges GST)" },
  { value: "COMPOSITION", label: "Composition (bill of supply)" },
  { value: "UNREGISTERED", label: "Not registered" },
];

export function BusinessGstFields({ values }: { values: BusinessGstValues }) {
  const [scheme, setScheme] = useState(values.gstScheme || "UNREGISTERED");
  const [gstin, setGstin] = useState(values.gstin);
  const [state, setState] = useState(values.gstState);
  const [pan, setPan] = useState(values.pan);
  const [prefix, setPrefix] = useState(values.invoicePrefix || "INV");
  const registered = scheme !== "UNREGISTERED";

  function onGstin(v: string) {
    setGstin(v);
    const g = normaliseGstin(v);
    if (isValidGstin(g)) {
      setState(stateFromGstin(g) ?? "");
      setPan(g.slice(2, 12));
    }
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2" data-gst-settings>
      <Field label="GST scheme" htmlFor="b-gstScheme">
        <FancySelect id="b-gstScheme" name="gstScheme" options={SCHEMES} value={scheme} onValueChange={setScheme} />
      </Field>
      <Field label="GSTIN" htmlFor="b-gstin" required={registered}>
        <GstinInput id="b-gstin" value={gstin} onChange={onGstin} />
      </Field>
      <Field label="Legal name (as on the GST certificate)" htmlFor="b-legalName">
        <Input id="b-legalName" name="legalName" defaultValue={values.legalName} />
      </Field>
      <Field label="PAN" htmlFor="b-pan">
        <Input id="b-pan" name="pan" value={pan} onChange={(e) => setPan(e.target.value.toUpperCase())} maxLength={10} className="font-mono uppercase" />
      </Field>
      <Field label="State" htmlFor="b-gstState" hint="Your own state: sales inside it get CGST and SGST, others IGST">
        <FancySelect id="b-gstState" name="gstState" options={STATE_OPTIONS} value={state} onValueChange={setState} placeholder="Choose state…" />
      </Field>
      <Field label="PIN code" htmlFor="b-pincode">
        <Input id="b-pincode" name="pincode" inputMode="numeric" defaultValue={values.pincode} maxLength={6} />
      </Field>
      <Field label="Invoice number prefix" htmlFor="b-invoicePrefix" hint={`Next invoices look like ${formatInvoiceNo(prefix, financialYear(new Date()), 1)}. Numbers restart each financial year.`}>
        <Input id="b-invoicePrefix" name="invoicePrefix" value={prefix} onChange={(e) => setPrefix(e.target.value)} maxLength={6} />
      </Field>
      {/* the checkbox comes first: FormData.get() returns the first value, so an unticked box sends "false" */}
      <div className="grid content-start gap-3 pt-6">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="roundOff" value="true" defaultChecked={values.roundOff !== "false"} className="size-4 accent-[var(--primary)]" />
          <input type="hidden" name="roundOff" value="false" />
          Round bill totals to whole rupees
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="eInvoice" value="true" defaultChecked={values.eInvoice === "true"} className="size-4 accent-[var(--primary)]" />
          <input type="hidden" name="eInvoice" value="false" />
          E-invoicing applies to this business
        </label>
      </div>
      <div className="sm:col-span-2">
        <h3 className="mt-2 text-sm font-semibold">Bank details for invoices</h3>
        <p className="text-xs text-muted-foreground">Printed on tax invoices so clients know where to pay.</p>
      </div>
      <Field label="Bank name" htmlFor="b-bankName">
        <Input id="b-bankName" name="bankName" defaultValue={values.bankName} />
      </Field>
      <Field label="Account number" htmlFor="b-bankAccount">
        <Input id="b-bankAccount" name="bankAccount" inputMode="numeric" defaultValue={values.bankAccount} />
      </Field>
      <Field label="IFSC" htmlFor="b-bankIfsc">
        <Input id="b-bankIfsc" name="bankIfsc" defaultValue={values.bankIfsc} maxLength={11} className="uppercase" />
      </Field>
    </div>
  );
}
