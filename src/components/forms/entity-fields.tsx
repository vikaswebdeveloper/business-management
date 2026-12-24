import { AmountField, DateField, Field, TextAreaField, TextField } from "@/components/forms/fields";
import { GstinSelect } from "@/components/forms/gstin-select";
import { TripFields } from "@/components/forms/trip-fields";
import { FancySelect } from "@/components/forms/fancy-select";
import type { LineInit, LineItemOption } from "@/components/forms/line-items";
import { Input } from "@/components/ui/input";
import { ItemGstFields, PartyGstFields, type ItemGstRow, type PartyGstRow } from "@/components/forms/gst-fields";
import { stateCodeOf } from "@/lib/gst";
import { AgainstInvoiceFields, type AgainstDoc } from "@/components/forms/against-invoice";
import { ADJUST_REASONS, STAFF_KINDS, WAGE_TYPES } from "@/lib/constants";
import { toISODate } from "@/lib/dates";
import { getBusiness, type Opt, type PartyOpt } from "@/lib/queries";
import { PartyLines } from "@/components/forms/party-tax";
import { ExpenseGstFields } from "@/components/forms/expense-gst";
import { PaymentTaxFields, type PaymentTaxRow } from "@/components/forms/payment-tax";
import { PurchaseTdsField, SaleTcsField } from "@/components/forms/doc-tds";
import type { GstScheme } from "@/lib/gst";
import { gtaModeOf, type GtaMode } from "@/lib/gst-doc";
import { getCurrentUser } from "@/lib/auth";

/** The business's GST settings as the entry forms need them. */
async function taxBusiness(): Promise<{ scheme: GstScheme; state: string | null; roundOff: boolean }> {
  const b = await getBusiness();
  const scheme = (["REGULAR", "COMPOSITION", "UNREGISTERED"].includes(b.gstScheme) ? b.gstScheme : "UNREGISTERED") as GstScheme;
  return { scheme, state: b.gstState || null, roundOff: b.roundOff !== "false" };
}

/** GTA mode for sales of a transport business (its freight items), null for other businesses. */
async function saleGta(): Promise<GtaMode | null> {
  const [user, b] = await Promise.all([getCurrentUser(), getBusiness()]);
  if (user?.business?.type !== "TRANSPORT") return null;
  return gtaModeOf(b.gtaMode);
}

const toOpts = (o: Opt[]) => o.map((x) => ({ value: String(x.id), label: x.name }));
const partyOpts = (p: PartyOpt[], withCity = true) =>
  p.map((x) => ({
    value: String(x.id),
    label: withCity && (x.type === "SUPPLIER" ? x.state : x.city) ? `${x.name} (${x.type === "SUPPLIER" ? x.state : x.city})` : x.name,
  }));

type Dec = string | number | { toString(): string } | null | undefined;
const s = (v: Dec) => (v === null || v === undefined ? "" : String(v));
const d = (v: Date | null | undefined) => (v ? toISODate(v) : "");

export function toLineInit(lines: { itemId: number; quantity: Dec; rate: Dec; discountPct?: Dec }[]): LineInit[] {
  return lines.map((l) => ({ itemId: l.itemId, quantity: s(l.quantity), rate: s(l.rate), discountPct: s(l.discountPct) }));
}

// ------------------------------------------------------------------ incoming

export async function IncomingFields({
  today,
  parties,
  types,
  items,
  places,
  trips = true,
  row,
}: {
  trips?: boolean;
  places: Opt[];
  today: string;
  parties: PartyOpt[];
  types: Opt[];
  items: LineItemOption[];
  row?: {
    date: Date;
    typeId: number | null;
    partyId: number;
    truckNo: string | null;
    driverName: string | null;
    fromPlace: string | null;
    toPlace: string | null;
    freight: Dec;
    billNo: string | null;
    note: string | null;
    placeOfSupply?: string | null;
    reverseCharge?: boolean;
    itcEligible?: boolean;
    billOfEntryNo?: string | null;
    billOfEntryDate?: Date | null;
    portCode?: string | null;
    tds?: Dec;
    tdsRate?: Dec;
    lines: { itemId: number; quantity: Dec; rate: Dec; discountPct?: Dec }[];
  } | null;
}) {
  const business = await taxBusiness();
  return (
    <>
      <DateField defaultValue={row ? d(row.date) : today} />
      <GstinSelect row={row} />
      <Field label="Type" htmlFor="f-typeId">
        <FancySelect name="typeId" options={toOpts(types)} defaultValue={String(row?.typeId ?? types[0]?.id ?? "")} placeholder="Choose type…" />
      </Field>
      {trips && <TripFields places={places} row={row} defaultTo="Surat" />}
      <PartyLines
        side="purchase"
        business={business}
        parties={parties}
        partyOptions={partyOpts(parties)}
        partyLabel="Supplier"
        partyPlaceholder="Choose supplier…"
        partyHint="Add suppliers in Settings"
        defaultPartyId={row ? String(row.partyId) : ""}
        defaultPlaceOfSupply={row?.placeOfSupply ?? null}
        defaultReverseCharge={row?.reverseCharge ?? false}
        withReverseCharge
        withImport
        importDefaults={row ? { billOfEntryNo: row.billOfEntryNo, billOfEntryDate: d(row.billOfEntryDate), portCode: row.portCode } : undefined}
        items={items}
        initial={row ? toLineInit(row.lines) : undefined}
        withFreight
        defaultFreight={row ? s(row.freight).replace(/^0$/, "") : ""}
      />
      <TextField name="billNo" label="Supplier's bill no." defaultValue={row?.billNo} />
      <label className="flex items-start gap-2 self-end pb-2 text-sm">
        <input type="hidden" name="itcEligible__present" value="1" />
        <input type="checkbox" name="itcEligible" defaultChecked={row?.itcEligible ?? true} className="mt-0.5 size-4 accent-[var(--primary)]" />
        <span>
          Claim input tax credit
          <span className="block text-xs text-muted-foreground">Untick for blocked credit (for example goods for personal use)</span>
        </span>
      </label>
      <PurchaseTdsField row={row} />
      <TextAreaField name="note" label="Note" defaultValue={row?.note} />
    </>
  );
}

// ------------------------------------------------------------------ outgoing

export async function OutgoingFields({
  today,
  parties,
  types,
  items,
  places,
  trips = true,
  row,
}: {
  trips?: boolean;
  places: Opt[];
  today: string;
  parties: PartyOpt[];
  types: Opt[];
  items: LineItemOption[];
  row?: {
    date: Date;
    typeId: number | null;
    partyId: number;
    truckNo: string | null;
    driverName: string | null;
    fromPlace: string | null;
    toPlace: string | null;
    challanNo: string | null;
    status: string;
    note: string | null;
    invoiceNo?: string | null;
    placeOfSupply?: string | null;
    reverseCharge?: boolean;
    distanceKm?: number | null;
    ewayBillNo?: string | null;
    irn?: string | null;
    ackNo?: string | null;
    ackDate?: Date | null;
    lut?: boolean;
    tcs?: Dec;
    tcsRate?: Dec;
    lines: { itemId: number; quantity: Dec; rate: Dec; discountPct?: Dec }[];
  } | null;
}) {
  const [business, gta] = await Promise.all([taxBusiness(), saleGta()]);
  return (
    <>
      <DateField defaultValue={row ? d(row.date) : today} />
      <GstinSelect row={row} />
      <Field label="Type" htmlFor="f-typeId">
        <FancySelect name="typeId" options={toOpts(types)} defaultValue={String(row?.typeId ?? types[0]?.id ?? "")} placeholder="Choose type…" />
      </Field>
      {trips && <TripFields places={places} row={row} defaultFrom="Surat" />}
      <PartyLines
        side="sale"
        business={business}
        parties={parties}
        partyOptions={partyOpts(parties)}
        partyLabel="Client"
        partyPlaceholder="Choose client…"
        defaultPartyId={row ? String(row.partyId) : ""}
        defaultPlaceOfSupply={row?.placeOfSupply ?? null}
        defaultReverseCharge={row?.reverseCharge ?? false}
        gta={gta}
        withLut
        defaultLut={row?.lut ?? false}
        items={items}
        initial={row ? toLineInit(row.lines) : undefined}
        prefillRate
        checkStock
      />
      {row?.invoiceNo && (
        <Field label={business.scheme === "REGULAR" ? "Tax invoice no." : "Bill no."}>
          <p className="py-1.5 text-sm font-medium" data-invoice-no>
            {row.invoiceNo}
          </p>
        </Field>
      )}
      <TextField name="challanNo" label="Challan / order no." defaultValue={row?.challanNo} hint={row ? undefined : "The invoice number is given automatically"} />
      <Field label="Order status" htmlFor="f-status">
        <FancySelect
          name="status"
          defaultValue={row?.status ?? "DELIVERED"}
          options={[
            { value: "DELIVERED", label: "Delivered" },
            { value: "PENDING", label: "Pending" },
          ]}
        />
      </Field>
      <TextAreaField name="note" label="Note" defaultValue={row?.note} />
      <SaleTcsField row={row} />
      {business.scheme === "REGULAR" && (
        <details className="group rounded-xl border border-dashed p-3 sm:col-span-2" open={!!(row?.ewayBillNo || row?.irn)} data-eway>
          <summary className="cursor-pointer text-sm font-medium">E-invoice and e-way bill</summary>
          <p className="mt-1 text-xs text-muted-foreground">
            Fill these after uploading the bill to the government portal. The distance is needed for the e-way bill.
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <TextField name="distanceKm" label="Distance (km)" type="number" defaultValue={row?.distanceKm ?? ""} />
            <TextField name="ewayBillNo" label="E-way bill no." defaultValue={row?.ewayBillNo} />
            <TextField name="irn" label="IRN (e-invoice)" defaultValue={row?.irn} />
            <TextField name="ackNo" label="Ack. no." defaultValue={row?.ackNo} />
            <Field label="Ack. date" htmlFor="f-ackDate">
              <Input id="f-ackDate" name="ackDate" type="date" defaultValue={d(row?.ackDate)} />
            </Field>
          </div>
        </details>
      )}
    </>
  );
}

// ------------------------------------------------------------------ payment

export async function PaymentFields({
  today,
  direction,
  parties,
  modes,
  terms,
  invoices,
  row,
}: {
  today: string;
  direction: "IN" | "OUT";
  parties: PartyOpt[];
  modes: Opt[];
  terms: Opt[];
  /** the party's invoices, to adjust a saved advance against (edit only) */
  invoices?: { id: number; label: string }[];
  row?: ({
    date: Date;
    partyId: number;
    amount: Dec;
    modeId: number | null;
    termId: number | null;
    reference: string | null;
    chequeNo: string | null;
    chequeDate: Date | null;
    bankName: string | null;
    note: string | null;
  } & PaymentTaxRow) | null;
}) {
  const isIn = direction === "IN";
  const biz = await taxBusiness();
  return (
    <>
      <input type="hidden" name="direction" value={direction} />
      <DateField defaultValue={row ? d(row.date) : today} />
      <Field label={isIn ? "Client" : "Supplier"} required htmlFor="f-partyId">
        <FancySelect
          name="partyId"
          options={partyOpts(parties, false)}
          defaultValue={row ? String(row.partyId) : ""}
          placeholder={isIn ? "Choose client…" : "Choose supplier…"}
          required
        />
      </Field>
      <AmountField defaultValue={s(row?.amount)} />
      <Field label="Mode" htmlFor="f-modeId">
        <FancySelect name="modeId" options={toOpts(modes)} defaultValue={String(row?.modeId ?? modes[0]?.id ?? "")} />
      </Field>
      <Field label="Terms" htmlFor="f-termId">
        <FancySelect name="termId" options={toOpts(terms)} defaultValue={String(row?.termId ?? terms[0]?.id ?? "")} />
      </Field>
      <TextField name="reference" label="Reference / UTR" defaultValue={row?.reference} />
      <fieldset className="grid gap-3 rounded-xl border border-dashed p-3 sm:col-span-2 sm:grid-cols-3">
        <legend className="px-1 text-xs text-muted-foreground">Paid by cheque? (fill to track clearing)</legend>
        <TextField name="chequeNo" label="Cheque no." defaultValue={row?.chequeNo} />
        <Field label="Cheque date" htmlFor="f-chequeDate">
          <Input id="f-chequeDate" name="chequeDate" type="date" defaultValue={d(row?.chequeDate)} />
        </Field>
        <TextField name="bankName" label="Bank" defaultValue={row?.bankName} />
      </fieldset>
      <PaymentTaxFields direction={direction} businessState={biz.state} gstRegistered={biz.scheme === "REGULAR"} invoices={invoices} row={row} />
      <TextAreaField name="note" label="Note" defaultValue={row?.note} />
    </>
  );
}

// ------------------------------------------------------------------ expense

export function ExpenseFields({
  today,
  categories,
  modes,
  row,
}: {
  today: string;
  categories: Opt[];
  modes: Opt[];
  row?: {
    date: Date;
    categoryId: number;
    amount: Dec;
    modeId: number | null;
    paidTo: string | null;
    note: string | null;
    supplierGstin?: string | null;
    taxable?: Dec;
    cgst?: Dec;
    sgst?: Dec;
    igst?: Dec;
    itcEligible?: boolean;
  } | null;
}) {
  return (
    <>
      <DateField defaultValue={row ? d(row.date) : today} />
      <GstinSelect row={row} />
      <Field label="Category" required htmlFor="f-categoryId">
        <FancySelect name="categoryId" options={toOpts(categories)} defaultValue={row ? String(row.categoryId) : ""} placeholder="Choose category…" required />
      </Field>
      <AmountField defaultValue={s(row?.amount)} />
      <Field label="Paid by" htmlFor="f-modeId">
        <FancySelect name="modeId" options={toOpts(modes)} defaultValue={String(row?.modeId ?? modes[0]?.id ?? "")} />
      </Field>
      <TextField name="paidTo" label="Paid to" defaultValue={row?.paidTo} full />
      <ExpenseGstFields
        row={
          row
            ? { supplierGstin: row.supplierGstin ?? null, taxable: row.taxable, cgst: row.cgst, sgst: row.sgst, igst: row.igst, itcEligible: row.itcEligible ?? false, amount: row.amount }
            : null
        }
      />
      <TextAreaField name="note" label="Note" defaultValue={row?.note} />
    </>
  );
}

// ------------------------------------------------------------------ staff

export function StaffPaymentFields({
  today,
  staff,
  modes,
  row,
}: {
  today: string;
  staff: { id: number; name: string }[];
  modes: Opt[];
  row?: { date: Date; staffId: number; kind: string; amount: Dec; modeId: number | null; note: string | null } | null;
}) {
  return (
    <>
      <DateField defaultValue={row ? d(row.date) : today} />
      <Field label="Staff member" required htmlFor="f-staffId">
        <FancySelect
          name="staffId"
          options={staff.map((x) => ({ value: String(x.id), label: x.name }))}
          defaultValue={row ? String(row.staffId) : ""}
          placeholder="Choose staff member…"
          required
        />
      </Field>
      <Field label="Payment type" htmlFor="f-kind">
        <FancySelect name="kind" options={STAFF_KINDS} defaultValue={row?.kind ?? "SALARY"} />
      </Field>
      <AmountField defaultValue={s(row?.amount)} />
      <Field label="Paid by" htmlFor="f-modeId">
        <FancySelect name="modeId" options={toOpts(modes)} defaultValue={String(row?.modeId ?? modes[0]?.id ?? "")} />
      </Field>
      <TextAreaField name="note" label="Note" defaultValue={row?.note} full={false} />
    </>
  );
}

export function StaffFields({
  today,
  row,
}: {
  today: string;
  row?: { name: string; phone: string | null; role: string | null; wageType: string; wageAmount: Dec; joinDate: Date } | null;
}) {
  return (
    <>
      <TextField name="name" label="Name" required defaultValue={row?.name} full />
      <TextField name="phone" label="Phone" defaultValue={row?.phone} />
      <TextField name="role" label="Role" defaultValue={row?.role} placeholder="Driver, loader…" />
      <DateField name="joinDate" label="Joining date" defaultValue={row ? d(row.joinDate) : today} required={false} />
      <Field label="Wage type" htmlFor="f-wageType">
        <FancySelect name="wageType" options={WAGE_TYPES} defaultValue={row?.wageType ?? "MONTHLY"} />
      </Field>
      <AmountField name="wageAmount" label="Salary / daily wage (₹)" defaultValue={s(row?.wageAmount)} required={false} />
    </>
  );
}

// ------------------------------------------------------------------ returns & adjustments

export async function ReturnFields({
  today,
  direction,
  parties,
  items,
  row,
  against = [],
}: {
  today: string;
  direction: "FROM_CLIENT" | "TO_SUPPLIER";
  parties: PartyOpt[];
  items: LineItemOption[];
  row?: {
    date: Date;
    partyId: number;
    reference: string | null;
    reason: string | null;
    note: string | null;
    placeOfSupply?: string | null;
    originalOutgoingId?: number | null;
    originalIncomingId?: number | null;
    reasonCode?: string | null;
    lines: { itemId: number; quantity: Dec; rate: Dec }[];
  } | null;
  /** the invoices (client returns) or purchase bills (supplier returns) a note can be against */
  against?: AgainstDoc[];
}) {
  const fromClient = direction === "FROM_CLIENT";
  const business = await taxBusiness();
  return (
    <>
      <input type="hidden" name="direction" value={direction} />
      <DateField defaultValue={row ? d(row.date) : today} />
      <GstinSelect row={row} />
      <PartyLines
        side={fromClient ? "sale" : "purchase"}
        business={business}
        parties={parties}
        partyOptions={partyOpts(parties, false)}
        partyLabel={fromClient ? "Client" : "Supplier"}
        partyPlaceholder={fromClient ? "Choose client…" : "Choose supplier…"}
        defaultPartyId={row ? String(row.partyId) : ""}
        defaultPlaceOfSupply={row?.placeOfSupply ?? null}
        items={items}
        initial={row ? toLineInit(row.lines) : undefined}
        prefillRate={fromClient}
      />
      <AgainstInvoiceFields
        name={fromClient ? "originalOutgoingId" : "originalIncomingId"}
        label={fromClient ? "Against invoice" : "Against purchase bill"}
        docs={against}
        defaultValue={fromClient ? row?.originalOutgoingId : row?.originalIncomingId}
        defaultPartyId={row?.partyId}
        defaultReason={row?.reasonCode}
      />
      <TextField name="reference" label={fromClient ? "Reference (if not linked)" : "Supplier's note or bill no."} defaultValue={row?.reference} />
      <TextField name="reason" label="Reason" defaultValue={row?.reason} placeholder="Damaged, wrong colour…" />
      <TextAreaField name="note" label="Note" defaultValue={row?.note} />
    </>
  );
}

export function AdjustmentFields({
  today,
  items,
  row,
}: {
  today: string;
  items: LineItemOption[];
  row?: { date: Date; itemId: number; reason: string; quantity: Dec; note: string | null } | null;
}) {
  const q = Number(s(row?.quantity) || 0);
  return (
    <>
      <DateField defaultValue={row ? d(row.date) : today} />
      <Field label="Item" required htmlFor="f-itemId">
        <FancySelect
          name="itemId"
          options={items.map((i) => ({ value: String(i.id), label: `${i.name} (${i.unit})` }))}
          defaultValue={row ? String(row.itemId) : ""}
          placeholder="Choose item…"
          required
        />
      </Field>
      <Field label="Reason" required htmlFor="f-reason">
        <FancySelect name="reason" options={ADJUST_REASONS} defaultValue={row?.reason ?? "DAMAGE"} />
      </Field>
      <Field label="For count correction" htmlFor="f-effect">
        <FancySelect
          name="effect"
          defaultValue={q < 0 ? "REMOVE" : "ADD"}
          options={[
            { value: "ADD", label: "Add to stock" },
            { value: "REMOVE", label: "Remove from stock" },
          ]}
        />
      </Field>
      <AmountField name="quantity" label="Quantity" defaultValue={row ? String(Math.abs(q)) : ""} />
      <TextAreaField name="note" label="Note" defaultValue={row?.note} full={false} />
    </>
  );
}

// ------------------------------------------------------------------ masters

export function ItemFields({
  units,
  row,
}: {
  units: Opt[];
  row?: ({ name: string; unit: string; defaultRate: Dec; purchaseRate: Dec; lowStockLevel: Dec; openingQty?: Dec; openingValue?: Dec } & ItemGstRow) | null;
}) {
  return (
    <>
      <TextField name="name" label="Item name" required defaultValue={row?.name} full />
      <Field label="Unit" htmlFor="f-unit">
        <FancySelect name="unit" options={units.map((u) => ({ value: u.name, label: u.name }))} defaultValue={row?.unit ?? units[0]?.name ?? "Pcs"} />
      </Field>
      <AmountField name="defaultRate" label="Selling price (₹)" defaultValue={s(row?.defaultRate)} required={false} />
      <AmountField name="purchaseRate" label="Purchase price (₹)" defaultValue={s(row?.purchaseRate)} required={false} />
      <AmountField name="lowStockLevel" label="Low-stock alert at" defaultValue={s(row?.lowStockLevel)} required={false} />
      <ItemGstFields row={row} />
      <fieldset className="grid gap-3 rounded-xl border border-dashed p-3 sm:col-span-2 sm:grid-cols-2" data-opening-stock>
        <legend className="px-1 text-xs text-muted-foreground">Opening stock: what you had before the first entry, at cost (not counted as profit)</legend>
        <AmountField name="openingQty" label="Opening quantity" defaultValue={Number(s(row?.openingQty)) ? s(row?.openingQty) : ""} required={false} />
        <AmountField name="openingValue" label="Opening value (₹)" defaultValue={Number(s(row?.openingValue)) ? s(row?.openingValue) : ""} required={false} />
      </fieldset>
    </>
  );
}

export function PartyFields({
  type,
  states,
  row,
}: {
  type: "CLIENT" | "SUPPLIER";
  states: Opt[];
  row?: ({
    name: string;
    phone: string | null;
    city: string | null;
    state: string | null;
    address: string | null;
    openingBalance: Dec;
    creditDays: number;
  } & PartyGstRow) | null;
}) {
  const isClient = type === "CLIENT";
  return (
    <>
      <input type="hidden" name="type" value={type} />
      <TextField name="name" label="Name" required defaultValue={row?.name} full />
      <TextField name="phone" label="Phone" defaultValue={row?.phone} />
      <TextField name="city" label="City" defaultValue={row ? row.city : isClient ? "Surat" : ""} />
      <PartyGstFields row={row} defaultState={isClient ? stateCodeOf(states.find((x) => x.name === "Gujarat")?.name ?? "Gujarat") : ""} />
      <Field label={isClient ? "Opening balance due (₹)" : "Opening balance payable (₹)"} htmlFor="f-openingBalance">
        <Input id="f-openingBalance" name="openingBalance" type="number" step="0.01" defaultValue={s(row?.openingBalance) === "0" ? "" : s(row?.openingBalance)} />
      </Field>
      <TextField name="creditDays" label="Credit days" type="number" defaultValue={row ? row.creditDays : 30} hint="Bills are due this many days after the bill date" />
      <TextAreaField name="address" label="Address" defaultValue={row?.address} />
    </>
  );
}

