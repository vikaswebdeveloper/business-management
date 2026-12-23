import { AmountField, DateField, Field, TextAreaField, TextField } from "@/components/forms/fields";
import { TripFields } from "@/components/forms/trip-fields";
import { FancySelect } from "@/components/forms/fancy-select";
import { LineItems, type LineInit, type LineItemOption } from "@/components/forms/line-items";
import { Input } from "@/components/ui/input";
import { ADJUST_REASONS, STAFF_KINDS, WAGE_TYPES } from "@/lib/constants";
import { toISODate } from "@/lib/dates";
import type { Opt, PartyOpt } from "@/lib/queries";

const toOpts = (o: Opt[]) => o.map((x) => ({ value: String(x.id), label: x.name }));
const partyOpts = (p: PartyOpt[], withCity = true) =>
  p.map((x) => ({
    value: String(x.id),
    label: withCity && (x.type === "SUPPLIER" ? x.state : x.city) ? `${x.name} (${x.type === "SUPPLIER" ? x.state : x.city})` : x.name,
  }));

type Dec = string | number | { toString(): string } | null | undefined;
const s = (v: Dec) => (v === null || v === undefined ? "" : String(v));
const d = (v: Date | null | undefined) => (v ? toISODate(v) : "");

export function toLineInit(lines: { itemId: number; quantity: Dec; rate: Dec }[]): LineInit[] {
  return lines.map((l) => ({ itemId: l.itemId, quantity: s(l.quantity), rate: s(l.rate) }));
}

// ------------------------------------------------------------------ incoming

export function IncomingFields({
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
    lines: { itemId: number; quantity: Dec; rate: Dec }[];
  } | null;
}) {
  return (
    <>
      <DateField defaultValue={row ? d(row.date) : today} />
      <Field label="Type" htmlFor="f-typeId">
        <FancySelect name="typeId" options={toOpts(types)} defaultValue={String(row?.typeId ?? types[0]?.id ?? "")} placeholder="Choose type…" />
      </Field>
      <Field label="Supplier" required full hint="Add suppliers in Settings" htmlFor="f-partyId">
        <FancySelect name="partyId" options={partyOpts(parties)} defaultValue={row ? String(row.partyId) : ""} placeholder="Choose supplier…" required />
      </Field>
      {trips && <TripFields places={places} row={row} defaultTo="Surat" />}
      <LineItems items={items} initial={row ? toLineInit(row.lines) : undefined} withFreight defaultFreight={row ? s(row.freight).replace(/^0$/, "") : ""} />
      <TextField name="billNo" label="Bill no." defaultValue={row?.billNo} />
      <TextAreaField name="note" label="Note" defaultValue={row?.note} />
    </>
  );
}

// ------------------------------------------------------------------ outgoing

export function OutgoingFields({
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
    lines: { itemId: number; quantity: Dec; rate: Dec }[];
  } | null;
}) {
  return (
    <>
      <DateField defaultValue={row ? d(row.date) : today} />
      <Field label="Type" htmlFor="f-typeId">
        <FancySelect name="typeId" options={toOpts(types)} defaultValue={String(row?.typeId ?? types[0]?.id ?? "")} placeholder="Choose type…" />
      </Field>
      <Field label="Client" required full htmlFor="f-partyId">
        <FancySelect name="partyId" options={partyOpts(parties)} defaultValue={row ? String(row.partyId) : ""} placeholder="Choose client…" required />
      </Field>
      {trips && <TripFields places={places} row={row} defaultFrom="Surat" />}
      <LineItems items={items} initial={row ? toLineInit(row.lines) : undefined} prefillRate checkStock />
      <TextField name="challanNo" label="Challan / invoice no." defaultValue={row?.challanNo} />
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
    </>
  );
}

// ------------------------------------------------------------------ payment

export function PaymentFields({
  today,
  direction,
  parties,
  modes,
  terms,
  row,
}: {
  today: string;
  direction: "IN" | "OUT";
  parties: PartyOpt[];
  modes: Opt[];
  terms: Opt[];
  row?: {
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
  } | null;
}) {
  const isIn = direction === "IN";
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
  } | null;
}) {
  return (
    <>
      <DateField defaultValue={row ? d(row.date) : today} />
      <Field label="Category" required htmlFor="f-categoryId">
        <FancySelect name="categoryId" options={toOpts(categories)} defaultValue={row ? String(row.categoryId) : ""} placeholder="Choose category…" required />
      </Field>
      <AmountField defaultValue={s(row?.amount)} />
      <Field label="Paid by" htmlFor="f-modeId">
        <FancySelect name="modeId" options={toOpts(modes)} defaultValue={String(row?.modeId ?? modes[0]?.id ?? "")} />
      </Field>
      <TextField name="paidTo" label="Paid to" defaultValue={row?.paidTo} full />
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

export function ReturnFields({
  today,
  direction,
  parties,
  items,
  row,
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
    lines: { itemId: number; quantity: Dec; rate: Dec }[];
  } | null;
}) {
  const fromClient = direction === "FROM_CLIENT";
  return (
    <>
      <input type="hidden" name="direction" value={direction} />
      <DateField defaultValue={row ? d(row.date) : today} />
      <Field label={fromClient ? "Client" : "Supplier"} required htmlFor="f-partyId">
        <FancySelect
          name="partyId"
          options={partyOpts(parties, false)}
          defaultValue={row ? String(row.partyId) : ""}
          placeholder={fromClient ? "Choose client…" : "Choose supplier…"}
          required
        />
      </Field>
      <LineItems items={items} initial={row ? toLineInit(row.lines) : undefined} prefillRate={fromClient} />
      <TextField name="reference" label={fromClient ? "Against challan no." : "Against bill no."} defaultValue={row?.reference} />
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
  row?: { name: string; unit: string; defaultRate: Dec; purchaseRate: Dec; lowStockLevel: Dec } | null;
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
  row?: {
    name: string;
    phone: string | null;
    city: string | null;
    state: string | null;
    address: string | null;
    openingBalance: Dec;
    creditDays: number;
  } | null;
}) {
  const isClient = type === "CLIENT";
  return (
    <>
      <input type="hidden" name="type" value={type} />
      <TextField name="name" label="Name" required defaultValue={row?.name} full />
      <TextField name="phone" label="Phone" defaultValue={row?.phone} />
      <TextField name="city" label="City" defaultValue={row ? row.city : isClient ? "Surat" : ""} />
      <Field label="State" htmlFor="f-state">
        <FancySelect
          name="state"
          options={states.map((x) => ({ value: x.name, label: x.name }))}
          defaultValue={row ? (row.state ?? "") : isClient ? "Gujarat" : ""}
          placeholder="Choose state…"
        />
      </Field>
      <Field label={isClient ? "Opening balance due (₹)" : "Opening balance payable (₹)"} htmlFor="f-openingBalance">
        <Input id="f-openingBalance" name="openingBalance" type="number" step="0.01" defaultValue={s(row?.openingBalance) === "0" ? "" : s(row?.openingBalance)} />
      </Field>
      <TextField name="creditDays" label="Credit days" type="number" defaultValue={row ? row.creditDays : 30} hint="Bills are due this many days after the bill date" />
      <TextAreaField name="address" label="Address" defaultValue={row?.address} />
    </>
  );
}

