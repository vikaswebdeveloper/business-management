import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { CheckCircle2, Circle, PartyPopper } from "lucide-react";
import { db } from "@/lib/db";
import { requireOwner } from "@/lib/auth";
import { fresh } from "@/lib/request";
import { getBusiness, getOptions } from "@/lib/queries";
import { saveItem, saveParty } from "@/app/actions";
import { PageHeader, Panel } from "@/components/layout/page";
import { Loading } from "@/components/layout/loading";
import { EntryDialog } from "@/components/forms/entry-dialog";
import { ItemFields, PartyFields } from "@/components/forms/entity-fields";
import { ImportPanel } from "../settings/import/import-panel";
import { SetupBankForm, SetupBusinessForm, SetupInvoiceForm, StepButtons, type SetupValues } from "./setup-forms";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Set up your business" };

export default function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <Suspense fallback={<Loading />}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

const STEPS = [
  { key: "business", label: "Business details", hint: "Name, GSTIN and address" },
  { key: "invoice", label: "Invoice settings", hint: "Number series, round-off and terms" },
  { key: "bank", label: "Bank details", hint: "Printed on invoices" },
  { key: "items", label: "Items", hint: "Products and services you sell or buy" },
  { key: "parties", label: "Clients and suppliers", hint: "Who you sell to and buy from" },
  { key: "done", label: "Ready", hint: "Start billing" },
] as const;
type StepKey = (typeof STEPS)[number]["key"];

const href = (k: StepKey) => `/setup?step=${k}`;
const nextOf = (k: StepKey) => STEPS[Math.min(STEPS.findIndex((s) => s.key === k) + 1, STEPS.length - 1)].key;
const prevOf = (k: StepKey) => STEPS[Math.max(STEPS.findIndex((s) => s.key === k) - 1, 0)].key;

/** What is done, worked out from what is saved (nothing is stored about the wizard itself). */
async function progress(): Promise<Record<StepKey, boolean>> {
  const [settings, items, parties] = await Promise.all([
    db.setting.findMany({ where: { key: { in: ["address", "gstScheme", "gstin", "invoicePrefix", "bankAccount"] } } }),
    db.item.count(),
    db.party.count(),
  ]);
  const has = (key: string) => settings.some((s) => s.key === key && s.value.trim() !== "");
  const p = {
    business: has("address") && (has("gstScheme") || has("gstin")),
    invoice: has("invoicePrefix"),
    bank: has("bankAccount"),
    items: items > 0,
    parties: parties > 0,
    done: false,
  };
  p.done = p.business && p.invoice && p.bank && p.items && p.parties;
  return p;
}

async function Content({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await fresh();
  const me = await requireOwner();
  const sp = await searchParams;
  const [done, b] = await Promise.all([progress(), getBusiness()]);
  const asked = STEPS.find((s) => s.key === sp.step)?.key;
  // without a step in the URL, carry on where the owner left off
  const step: StepKey = asked ?? STEPS.find((s) => s.key !== "done" && !done[s.key])?.key ?? "done";
  const current = STEPS.find((s) => s.key === step)!;
  const finished = STEPS.filter((s) => s.key !== "done" && done[s.key]).length;
  const values: SetupValues = {
    businessName: b.businessName,
    legalName: b.legalName,
    gstScheme: b.gstScheme,
    gstin: b.gstin,
    gstState: b.gstState,
    pan: b.pan,
    address: b.address,
    pincode: b.pincode,
    phone: b.phone,
    email: b.email,
    invoicePrefix: b.invoicePrefix,
    roundOff: b.roundOff,
    invoiceFooter: b.invoiceFooter,
    bankName: b.bankName,
    bankAccount: b.bankAccount,
    bankIfsc: b.bankIfsc,
  };

  return (
    <>
      <PageHeader title="Set up your business" description="A few short steps. Skip any of them and come back later: this page sees what you have already saved." />
      <div className="grid items-start gap-5 lg:grid-cols-[17rem_minmax(0,1fr)]">
        <nav aria-label="Setup steps" data-setup-steps className="rounded-xl border bg-card p-3">
          <p className="px-2 pb-2 text-xs text-muted-foreground" data-setup-progress>
            {finished} of {STEPS.length - 1} done
          </p>
          <ol className="grid gap-0.5">
            {STEPS.map((s, i) => (
              <li key={s.key}>
                <Link
                  href={href(s.key)}
                  aria-current={s.key === step ? "step" : undefined}
                  data-step={s.key}
                  data-done={done[s.key] || undefined}
                  className={cn("flex items-start gap-3 rounded-lg px-2 py-2 hover:bg-muted/60", s.key === step && "bg-primary/8 ring-1 ring-primary/20")}
                >
                  {done[s.key] ? <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-600" /> : <Circle className="mt-0.5 size-5 shrink-0 text-muted-foreground/60" />}
                  <span className="min-w-0">
                    <span className="block text-sm font-medium">
                      {i + 1}. {s.label}
                    </span>
                    <span className="block text-xs text-muted-foreground">{s.hint}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </nav>

        <Panel title={current.label} description={current.hint}>
          {step === "business" && <SetupBusinessForm values={values} trips={me.business.trips} next={href("invoice")} skip={href("invoice")} />}
          {step === "invoice" && <SetupInvoiceForm values={values} next={href("bank")} back={href("business")} skip={href("bank")} />}
          {step === "bank" && <SetupBankForm values={values} next={href("items")} back={href("invoice")} skip={href("items")} />}
          {step === "items" && <ItemsStep />}
          {step === "parties" && <PartiesStep />}
          {step === "done" && <DoneStep done={done} />}
        </Panel>
      </div>
    </>
  );
}

function Continue({ step }: { step: StepKey }) {
  return (
    <div className="mt-5 flex flex-wrap items-center gap-3 border-t pt-4">
      <Link href={href(nextOf(step))} className="inline-flex h-9 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90" data-setup-continue>
        Continue
      </Link>
      <StepButtons back={href(prevOf(step))} saveLabel={null} />
    </div>
  );
}

async function ItemsStep() {
  const [count, recent, units] = await Promise.all([
    db.item.count(),
    db.item.findMany({ orderBy: { id: "desc" }, take: 6, select: { id: true, name: true } }),
    getOptions("UNIT"),
  ]);
  return (
    <div className="grid gap-5">
      <p className="text-sm" data-setup-count>
        {count === 0 ? "No items yet." : `${count} ${count === 1 ? "item" : "items"} so far: ${recent.map((r) => r.name).join(", ")}${count > recent.length ? " ..." : ""}`}
      </p>
      <div>
        <h3 className="mb-2 text-sm font-semibold">Add one by one</h3>
        <EntryDialog title="New item" triggerLabel="Item" action={saveItem}>
          <ItemFields units={units} />
        </EntryDialog>
      </div>
      <div>
        <h3 className="mb-2 text-sm font-semibold">Or import a list from Excel</h3>
        <ImportPanel kind="items" />
      </div>
      <Continue step="items" />
    </div>
  );
}

async function PartiesStep() {
  const [clients, suppliers, states] = await Promise.all([db.party.count({ where: { type: "CLIENT" } }), db.party.count({ where: { type: "SUPPLIER" } }), getOptions("STATE")]);
  return (
    <div className="grid gap-5">
      <p className="text-sm" data-setup-count>
        {clients} {clients === 1 ? "client" : "clients"} and {suppliers} {suppliers === 1 ? "supplier" : "suppliers"} so far.
      </p>
      <div>
        <h3 className="mb-2 text-sm font-semibold">Add one by one</h3>
        <div className="flex flex-wrap gap-2">
          <EntryDialog title="New client" triggerLabel="Client" action={saveParty}>
            <PartyFields type="CLIENT" states={states} />
          </EntryDialog>
          <EntryDialog title="New supplier" triggerLabel="Supplier" triggerVariant="outline" action={saveParty}>
            <PartyFields type="SUPPLIER" states={states} />
          </EntryDialog>
        </div>
      </div>
      <div>
        <h3 className="mb-2 text-sm font-semibold">Or import a list from Excel</h3>
        <ImportPanel kind="parties" />
      </div>
      <Continue step="parties" />
    </div>
  );
}

function DoneStep({ done }: { done: Record<StepKey, boolean> }) {
  const left = STEPS.filter((s) => s.key !== "done" && !done[s.key]);
  return (
    <div className="grid gap-4" data-setup-done>
      {left.length === 0 ? (
        <p className="flex items-center gap-2 text-sm font-medium text-emerald-700 dark:text-emerald-400">
          <PartyPopper className="size-5" /> Everything is set up. You can start billing.
        </p>
      ) : (
        <div className="text-sm">
          <p>You can start billing now. These steps are still open, and you can finish them any time:</p>
          <ul className="mt-2 list-disc pl-5">
            {left.map((s) => (
              <li key={s.key}>
                <Link href={href(s.key)} className="text-primary underline-offset-4 hover:underline">
                  {s.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <Link href="/outgoing?new=sale" className="inline-flex h-9 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90">
          Make the first sale
        </Link>
        <Link href="/dashboard" className="inline-flex h-9 items-center rounded-lg border bg-card px-4 text-sm font-medium hover:bg-muted">
          Go to the dashboard
        </Link>
        <Link href="/settings/import" className="inline-flex h-9 items-center rounded-lg border bg-card px-4 text-sm font-medium hover:bg-muted">
          Import and export
        </Link>
      </div>
    </div>
  );
}
