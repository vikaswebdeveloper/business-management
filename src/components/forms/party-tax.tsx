"use client";

import { useState } from "react";
import { Field } from "@/components/forms/fields";
import { FancySelect, type FancyOption } from "@/components/forms/fancy-select";
import { LineItems, type LineInit, type LineItemOption, type LineTax } from "@/components/forms/line-items";
import { GST_STATES, type GstScheme } from "@/lib/gst";
import { defaultPlaceOfSupply, type DocSide } from "@/lib/gst-doc";
import { QuickAddParty, partyLabel as quickPartyLabel, useQuickAddAllowed } from "@/components/forms/quick-add";

/** A client or supplier as the entry form needs it. */
export type TaxParty = {
  id: number;
  name: string;
  city: string | null;
  state: string | null;
  type: string;
  gstType?: string | null;
  gstin?: string | null;
  stateCode?: string | null;
};

const STATE_OPTIONS: FancyOption[] = Object.entries(GST_STATES).map(([code, name]) => ({ value: code, label: `${code} - ${name}` }));

/**
 * The party select, the place of supply and the item lines of a sale, purchase or return. Choosing the party sets the
 * place of supply (until it is changed by hand), and the lines show the GST that applies.
 */
export function PartyLines({
  side,
  business,
  parties: listedParties,
  partyOptions: listedOptions,
  partyLabel,
  partyPlaceholder,
  partyHint,
  defaultPartyId,
  defaultPlaceOfSupply: savedPos,
  defaultReverseCharge = false,
  withReverseCharge = false,
  items,
  initial,
  prefillRate,
  lockRate,
  checkStock,
  withFreight,
  defaultFreight,
  partyAddNew,
}: {
  side: DocSide;
  business: { scheme: GstScheme; state: string | null; roundOff: boolean };
  parties: TaxParty[];
  /** labels for the party select (e.g. with the city) */
  partyOptions: FancyOption[];
  partyLabel: string;
  partyPlaceholder: string;
  partyHint?: string;
  defaultPartyId?: string;
  defaultPlaceOfSupply?: string | null;
  defaultReverseCharge?: boolean;
  withReverseCharge?: boolean;
  items: LineItemOption[];
  initial?: LineInit[];
  prefillRate?: boolean;
  lockRate?: boolean;
  checkStock?: boolean;
  withFreight?: boolean;
  defaultFreight?: string;
  /** an extra "+ Add new ..." entry in the party select */
  partyAddNew?: { label: string; onSelect: () => void };
}) {
  // clients or suppliers added from this form ("+ Add new client")
  const canAdd = useQuickAddAllowed();
  const [addedParties, setAddedParties] = useState<TaxParty[]>([]);
  const [addingParty, setAddingParty] = useState(false);
  const parties = addedParties.length ? [...listedParties, ...addedParties] : listedParties;
  const partyOptions = addedParties.length ? [...listedOptions, ...addedParties.map((p) => ({ value: String(p.id), label: quickPartyLabel(p) }))] : listedOptions;
  const partyType = side === "sale" ? "CLIENT" : "SUPPLIER";
  const [partyId, setPartyId] = useState(defaultPartyId ?? "");
  const party = parties.find((p) => String(p.id) === partyId) ?? null;
  // null: follow the party; a code: chosen by hand (or saved on the entry being edited)
  const [posPicked, setPosPicked] = useState<string | null>(savedPos ?? null);
  const [reverseCharge, setReverseCharge] = useState(defaultReverseCharge);
  const pos = posPicked ?? defaultPlaceOfSupply(side, party, business.state) ?? "";
  const registered = business.scheme !== "UNREGISTERED";

  const tax: LineTax = { side, business, party, placeOfSupply: pos || null, reverseCharge };

  return (
    <>
      <Field label={partyLabel} required full hint={partyHint} htmlFor="f-partyId">
        <FancySelect
          name="partyId"
          options={partyOptions}
          value={partyId}
          onValueChange={setPartyId}
          placeholder={partyPlaceholder}
          required
          addNew={partyAddNew ?? (canAdd ? { label: partyType === "CLIENT" ? "+ Add new client" : "+ Add new supplier", onSelect: () => setAddingParty(true) } : undefined)}
        />
      </Field>
      {canAdd && (
        <QuickAddParty
          type={partyType}
          open={addingParty}
          onOpenChange={setAddingParty}
          onAdded={(p) => {
            setAddedParties((a) => [...a, p]);
            setPartyId(String(p.id));
          }}
        />
      )}
      {(registered || side === "purchase") && (
        <Field label="Place of supply" htmlFor="f-placeOfSupply" hint={party?.gstin ? `GSTIN ${party.gstin}` : party ? "Unregistered party" : undefined}>
          <FancySelect
            name="placeOfSupply"
            options={STATE_OPTIONS}
            value={pos}
            onValueChange={(v) => setPosPicked(v)}
            placeholder="Choose state…"
            ariaLabel="Place of supply"
          />
        </Field>
      )}
      {withReverseCharge && (
        <label className="flex items-start gap-2 self-end pb-2 text-sm">
          <input
            type="checkbox"
            name="reverseCharge"
            checked={reverseCharge}
            onChange={(e) => setReverseCharge(e.target.checked)}
            className="mt-0.5 size-4 accent-[var(--primary)]"
          />
          <span>
            Reverse charge
            <span className="block text-xs text-muted-foreground">You pay the GST on this purchase to the government</span>
          </span>
        </label>
      )}
      <LineItems
        items={items}
        initial={initial}
        prefillRate={prefillRate}
        lockRate={lockRate}
        checkStock={checkStock}
        withFreight={withFreight}
        defaultFreight={defaultFreight}
        tax={tax}
      />
    </>
  );
}
