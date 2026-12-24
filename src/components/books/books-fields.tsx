import { AmountField, DateField, Field, TextAreaField, TextField } from "@/components/forms/fields";
import { FancySelect } from "@/components/forms/fancy-select";
import { Input } from "@/components/ui/input";
import { ACCOUNT_GROUPS, groupLabel } from "@/lib/books-math";
import { toISODate } from "@/lib/dates";

type Dec = string | number | { toString(): string } | null | undefined;
const num = (v: Dec) => (v === null || v === undefined ? 0 : Number(String(v)));

export type AccountRow = { name: string; group: string; openingBalance: Dec; depreciationRate: Dec };

export function LedgerAccountFields({ row }: { row?: AccountRow | null }) {
  const opening = num(row?.openingBalance);
  return (
    <>
      <TextField name="name" label="Account name" required defaultValue={row?.name} full />
      <Field label="Group" required htmlFor="f-group" full hint="Decides where the account shows: balance sheet, or profit and loss">
        <FancySelect
          name="group"
          id="f-group"
          ariaLabel="Group"
          options={ACCOUNT_GROUPS.map((g) => ({ value: g.value, label: `${g.label} - ${g.hint}` }))}
          defaultValue={row?.group ?? "INDIRECT_EXPENSE"}
          required
        />
      </Field>
      <Field label="Opening balance (₹)" htmlFor="f-openingBalance">
        <Input id="f-openingBalance" name="openingBalance" type="number" step="0.01" min="0" defaultValue={opening ? String(Math.abs(opening)) : ""} />
      </Field>
      <Field label="Opening balance is" htmlFor="f-openingSide">
        <FancySelect
          name="openingSide"
          id="f-openingSide"
          ariaLabel="Opening balance is"
          options={[
            { value: "DR", label: "Debit (asset, expense, drawings)" },
            { value: "CR", label: "Credit (capital, loan, income)" },
          ]}
          defaultValue={opening < 0 ? "CR" : "DR"}
        />
      </Field>
      <Field label="Depreciation per year (%)" htmlFor="f-depreciationRate" hint="Fixed assets only, on the written-down value. Example: vehicles 15, computers 40." full>
        <Input id="f-depreciationRate" name="depreciationRate" type="number" step="0.01" min="0" max="100" defaultValue={num(row?.depreciationRate) || ""} />
      </Field>
    </>
  );
}

export type JournalRow = { date: Date; debitAccountId: number; creditAccountId: number; amount: Dec; note: string | null };
export type AccountOpt = { id: number; name: string; group: string; active: boolean };

export function JournalFields({ today, accounts, row }: { today: string; accounts: AccountOpt[]; row?: JournalRow | null }) {
  const opts = accounts.map((a) => ({ value: String(a.id), label: `${a.name} (${groupLabel(a.group)})` }));
  return (
    <>
      <DateField defaultValue={row ? toISODate(row.date) : today} />
      <AmountField defaultValue={row ? String(row.amount) : ""} />
      <Field label="Debit account (receives)" required htmlFor="f-debitAccountId" full>
        <FancySelect name="debitAccountId" id="f-debitAccountId" ariaLabel="Debit account" options={opts} defaultValue={row ? String(row.debitAccountId) : ""} placeholder="Choose account…" required />
      </Field>
      <Field label="Credit account (gives)" required htmlFor="f-creditAccountId" full>
        <FancySelect name="creditAccountId" id="f-creditAccountId" ariaLabel="Credit account" options={opts} defaultValue={row ? String(row.creditAccountId) : ""} placeholder="Choose account…" required />
      </Field>
      <TextAreaField name="note" label="Narration" defaultValue={row?.note} placeholder="For example: capital brought in, loan from bank, interest received" />
    </>
  );
}
