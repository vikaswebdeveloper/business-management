import { DateField, Field, TextAreaField } from "@/components/forms/fields";
import { GstinSelect } from "@/components/forms/gstin-select";
import { PartyLines } from "@/components/forms/party-tax";
import type { LineItemOption } from "@/components/forms/line-items";
import { toLineInit } from "@/components/forms/entity-fields";
import { Input } from "@/components/ui/input";
import { getCurrentUser } from "@/lib/auth";
import { getBusiness, type PartyOpt } from "@/lib/queries";
import { toISODate } from "@/lib/dates";
import { gtaModeOf } from "@/lib/gst-doc";
import type { GstScheme } from "@/lib/gst";
import { ORDER_KINDS, type OrderKind } from "@/lib/orders";

type Dec = string | number | { toString(): string } | null | undefined;

export type OrderRow = {
  date: Date;
  validUntil: Date | null;
  partyId: number;
  placeOfSupply: string | null;
  terms: string | null;
  note: string | null;
  branchId: number | null;
  lines: { itemId: number; quantity: Dec; rate: Dec; discountPct?: Dec }[];
};

/** Fields of a quotation (to a client) or a purchase order (to a supplier): the same party, GST and line items as a sale or purchase. */
export async function OrderFields({
  kind,
  today,
  parties,
  items,
  row,
}: {
  kind: OrderKind;
  today: string;
  parties: PartyOpt[];
  items: LineItemOption[];
  row?: OrderRow | null;
}) {
  const k = ORDER_KINDS[kind];
  const [b, user] = await Promise.all([getBusiness(), getCurrentUser()]);
  const scheme = (["REGULAR", "COMPOSITION", "UNREGISTERED"].includes(b.gstScheme) ? b.gstScheme : "UNREGISTERED") as GstScheme;
  const business = { scheme, state: b.gstState || null, roundOff: b.roundOff !== "false" };
  const gta = kind === "QUOTE" && user?.business?.type === "TRANSPORT" ? gtaModeOf(b.gtaMode) : null;
  // default terms from the business settings, when the business has saved some
  const savedTerms = (b as unknown as Record<string, string | undefined>).terms ?? "";
  const partyOptions = parties.map((p) => ({
    value: String(p.id),
    label: (kind === "PO" ? p.state : p.city) ? `${p.name} (${kind === "PO" ? p.state : p.city})` : p.name,
  }));
  return (
    <>
      <input type="hidden" name="kind" value={kind} />
      <DateField defaultValue={row ? toISODate(row.date) : today} />
      {kind === "QUOTE" ? (
        <Field label="Valid until" htmlFor="f-validUntil" hint="Leave empty if the prices have no end date">
          <Input id="f-validUntil" name="validUntil" type="date" defaultValue={row?.validUntil ? toISODate(row.validUntil) : ""} />
        </Field>
      ) : (
        <div className="hidden sm:block" />
      )}
      <GstinSelect row={row} />
      <PartyLines
        side={k.side}
        business={business}
        parties={parties}
        partyOptions={partyOptions}
        partyLabel={kind === "QUOTE" ? "Client" : "Supplier"}
        partyPlaceholder={kind === "QUOTE" ? "Choose client…" : "Choose supplier…"}
        defaultPartyId={row ? String(row.partyId) : ""}
        defaultPlaceOfSupply={row?.placeOfSupply ?? null}
        gta={gta}
        withLut={kind === "QUOTE"}
        items={items}
        initial={row ? toLineInit(row.lines) : undefined}
        prefillRate
      />
      <TextAreaField name="terms" label="Terms and conditions" defaultValue={row ? row.terms : savedTerms} rows={3} />
      <TextAreaField name="note" label="Note" defaultValue={row?.note} />
    </>
  );
}
