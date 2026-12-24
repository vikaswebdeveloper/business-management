"use client";

import { useState } from "react";
import { Field } from "@/components/forms/fields";
import { Input } from "@/components/ui/input";
import { FancySelect, type FancyOption } from "@/components/forms/fancy-select";
import { LineItems, type LineInit, type LineItemOption, type LineTax } from "@/components/forms/line-items";
import { GST_STATES, type GstScheme } from "@/lib/gst";
import { defaultPlaceOfSupply, gtaDefaultReverseCharge, lutAllowed, type DocSide, type GtaMode } from "@/lib/gst-doc";
import { QuickAddParty, partyLabel as quickPartyLabel, useQuickAddAllowed } from "@/components/forms/quick-add";
import { useGstinState } from "@/components/forms/gstin-state";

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
  business: businessMain,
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
  gta = null,
  withLut = false,
  defaultLut = false,
  withImport = false,
  importDefaults,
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
  /** sales of a transport business: freight follows the GTA mode, and reverse charge can be ticked on the sale */
  gta?: GtaMode | null;
  /** sales: offer "Export / SEZ under LUT" when the client is abroad or in an SEZ */
  withLut?: boolean;
  defaultLut?: boolean;
  /** purchases: bill of entry fields when the supplier is abroad (import of goods) */
  withImport?: boolean;
  importDefaults?: { billOfEntryNo?: string | null; billOfEntryDate?: string; portCode?: string | null };
}) {
  // the GSTIN picked on the form (a branch in another state changes the tax type)
  const branchState = useGstinState();
  const business = branchState ? { ...businessMain, state: branchState } : businessMain;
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
  // sales under GTA: reverse charge follows the client (registered clients pay the tax) until ticked by hand
  const saleRcm = side === "sale" && !!gta && gta !== "OFF";
  const [rcPicked, setRcPicked] = useState<boolean | null>(saleRcm && !defaultPartyId ? null : defaultReverseCharge);
  // GTA reverse charge is for the transport service only: a bill with goods on it is taxed normally
  const [servicesOnly, setServicesOnly] = useState(false);
  const reverseCharge = rcPicked ?? (saleRcm ? servicesOnly && gtaDefaultReverseCharge(gta, party) : false);
  const setReverseCharge = (v: boolean) => setRcPicked(v);
  const pos = posPicked ?? defaultPlaceOfSupply(side, party, business.state) ?? "";
  const registered = business.scheme !== "UNREGISTERED";
  const [lutPicked, setLut] = useState(defaultLut);
  const showLut = withLut && side === "sale" && business.scheme === "REGULAR" && lutAllowed(party);
  const lut = showLut && lutPicked;
  const showImport = withImport && side === "purchase" && party?.gstType === "OVERSEAS";

  const tax: LineTax = { side, business, party, placeOfSupply: pos || null, reverseCharge, lut, gta: side === "sale" ? gta : null };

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
      {(withReverseCharge || saleRcm || (side === "sale" && defaultReverseCharge)) && (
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
            <span className="block text-xs text-muted-foreground">
              {side === "sale" ? "The client pays the GST to the government (GTA freight to a registered client)" : "You pay the GST on this purchase to the government"}
            </span>
          </span>
        </label>
      )}
      {showLut && (
        <label className="flex items-start gap-2 self-end pb-2 text-sm" data-lut>
          <input type="checkbox" name="lut" checked={lutPicked} onChange={(e) => setLut(e.target.checked)} className="mt-0.5 size-4 accent-[var(--primary)]" />
          <span>
            Export / SEZ under LUT (no IGST)
            <span className="block text-xs text-muted-foreground">Zero-rated supply under a letter of undertaking or bond</span>
          </span>
        </label>
      )}
      {showImport && (
        <fieldset className="grid gap-3 rounded-xl border border-dashed p-3 sm:col-span-2 sm:grid-cols-3" data-import>
          <legend className="px-1 text-xs text-muted-foreground">Import of goods: bill of entry (the IGST paid at customs is claimed as ITC)</legend>
          <Field label="Bill of entry no." htmlFor="f-billOfEntryNo">
            <Input id="f-billOfEntryNo" name="billOfEntryNo" defaultValue={importDefaults?.billOfEntryNo ?? ""} maxLength={20} />
          </Field>
          <Field label="Bill of entry date" htmlFor="f-billOfEntryDate">
            <Input id="f-billOfEntryDate" name="billOfEntryDate" type="date" defaultValue={importDefaults?.billOfEntryDate ?? ""} />
          </Field>
          <Field label="Port code" htmlFor="f-portCode">
            <Input id="f-portCode" name="portCode" defaultValue={importDefaults?.portCode ?? ""} maxLength={6} placeholder="INNSA1" className="uppercase" />
          </Field>
        </fieldset>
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
        onServicesOnly={saleRcm ? setServicesOnly : undefined}
      />
    </>
  );
}
