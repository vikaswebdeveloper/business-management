"use client";

import { useEffect, useRef, useState } from "react";
import { Field } from "@/components/forms/fields";
import { FancySelect } from "@/components/forms/fancy-select";
import { NOTE_REASONS } from "@/lib/gst-math";

export type AgainstDoc = { id: number; partyId: number; label: string };

/**
 * Credit and debit notes: the invoice (or purchase bill) the note is against, and the GST reason code. Only the
 * chosen party's documents are offered; the party comes from the form's partyId field, which the party picker fills.
 */
export function AgainstInvoiceFields({
  name,
  label,
  docs,
  defaultValue,
  defaultPartyId,
  defaultReason,
}: {
  name: "originalOutgoingId" | "originalIncomingId";
  label: string;
  docs: AgainstDoc[];
  defaultValue?: number | null;
  defaultPartyId?: number | null;
  defaultReason?: string | null;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [partyId, setPartyId] = useState(defaultPartyId ? String(defaultPartyId) : "");
  const [value, setValue] = useState(defaultValue ? String(defaultValue) : "");

  useEffect(() => {
    // the party picker keeps its value in a hidden input; a hidden input's value is reflected in its attribute
    const input = ref.current?.closest("form")?.querySelector<HTMLInputElement>('input[name="partyId"]');
    if (!input) return;
    const sync = () => setPartyId(input.value);
    sync();
    const obs = new MutationObserver(sync);
    obs.observe(input, { attributes: true, attributeFilter: ["value"] });
    return () => obs.disconnect();
  }, []);

  const options = docs.filter((d) => String(d.partyId) === partyId).map((d) => ({ value: String(d.id), label: d.label }));
  // a document of another party is dropped when the party changes
  const current = options.some((o) => o.value === value) ? value : "";

  return (
    <div ref={ref} className="contents">
      <Field label={label} htmlFor={`f-${name}`} hint={partyId ? undefined : "Choose the party first"}>
        <FancySelect
          id={`f-${name}`}
          name={name}
          options={[{ value: "", label: "Not linked" }, ...options]}
          value={current}
          onValueChange={setValue}
          placeholder={options.length ? "Choose…" : "No documents for this party"}
        />
      </Field>
      <Field label="GST reason" htmlFor="f-reasonCode">
        <FancySelect id="f-reasonCode" name="reasonCode" options={[...NOTE_REASONS]} defaultValue={defaultReason || "01"} />
      </Field>
    </div>
  );
}
