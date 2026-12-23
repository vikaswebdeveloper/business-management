import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Building2, CheckCircle2, Layers, Store, Truck } from "lucide-react";
import { rawDb } from "@/lib/db-raw";
import { requireAdmin } from "@/lib/auth";
import { fresh } from "@/lib/request";
import { fmtDate } from "@/lib/dates";
import { subscriptionState } from "@/lib/plans";
import { BUSINESS_TYPES } from "@/lib/provision";
import { createBusiness, renameBusiness } from "@/app/admin-actions";
import { PageHeader, Kpi, KpiGrid } from "@/components/layout/page";
import { Loading } from "@/components/layout/loading";
import { EntryDialog } from "@/components/forms/entry-dialog";
import { EditLink } from "@/components/forms/row-actions";
import { Field, TextField } from "@/components/forms/fields";
import { FancySelect } from "@/components/forms/fancy-select";
import { ManageLoginsButton, OpenBusinessButton, ToggleBusinessButton } from "@/components/admin/business-controls";
import { Badge } from "@/components/ui/badge";
import { buildHref } from "@/lib/url";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Businesses" };

export default function Page({ searchParams }: PageProps<"/businesses">) {
  return (
    <Suspense fallback={<Loading />}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

const TYPE_OPTIONS = BUSINESS_TYPES.map((t) => ({ value: t.value, label: t.label }));
const typeLabel = (t: string) => BUSINESS_TYPES.find((x) => x.value === t)?.label ?? t;

async function Content({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await fresh();
  const sp = await searchParams;
  const admin = await requireAdmin();
  const [org, businesses] = await Promise.all([
    rawDb.organization.findUnique({ where: { id: admin.orgId } }),
    rawDb.business.findMany({
      where: { orgId: admin.orgId },
      orderBy: { createdAt: "asc" },
      include: { users: { where: { role: { in: ["OWNER", "STAFF"] } }, select: { username: true, email: true, role: true, active: true }, orderBy: { id: "asc" } } },
    }),
  ]);
  const limit = org?.businessLimit ?? 1;
  const full = businesses.length >= limit;
  const state = subscriptionState(org?.paidUntil);
  const canAdd = !full && state === "ACTIVE";
  const editId = typeof sp.edit === "string" ? Number.parseInt(sp.edit, 10) : NaN;
  const editRow = Number.isFinite(editId) ? businesses.find((b) => b.id === editId) : undefined;
  const activeCount = businesses.filter((b) => b.active).length;

  return (
    <>
      <PageHeader
        title="Your businesses"
        description="Each business has its own clients, items, entries, reports and logins. Open one to work in it, or give each business owner their own login."
      >
        {canAdd && (
          <EntryDialog title="New business" triggerLabel="New business" action={createBusiness}>
            <TextField name="name" label="Business name" required full autoFocus />
            <Field label="Type of business" htmlFor="f-type" full>
              <FancySelect name="type" options={TYPE_OPTIONS} defaultValue="GENERAL" />
            </Field>
            <p className="-mt-2 text-xs text-muted-foreground sm:col-span-2">
              Transport or distribution also records the vehicle, driver and route on each order. You can turn this on or off later in Settings.
            </p>
            <div className="sm:col-span-2">
              <div className="mb-3 border-t pt-4 text-sm font-medium">Login for this business</div>
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField name="ownerName" label="Owner's name" required />
                <TextField name="email" label="Owner's email" type="email" required hint="The owner logs in with this email" />
                <TextField name="password" label="Password" type="password" required full hint="At least 10 characters with letters and numbers" />
              </div>
            </div>
          </EntryDialog>
        )}
      </PageHeader>
      {editRow && (
        <EntryDialog key={editRow.id} edit id={editRow.id} title="Rename business" action={renameBusiness}>
          <TextField name="name" label="Business name" required full defaultValue={editRow.name} />
        </EntryDialog>
      )}
      <KpiGrid className="xl:grid-cols-3">
        <Kpi label="Businesses" value={`${businesses.length} of ${limit}`} sub={full ? "Plan limit reached" : `${limit - businesses.length} more allowed on your plan`} icon={<Layers />} accent="violet" tone={full ? "warn" : undefined} />
        <Kpi label="Switched on" value={activeCount} icon={<CheckCircle2 />} accent="green" />
        <Kpi label="Switched off" value={businesses.length - activeCount} icon={<Building2 />} accent="amber" />
      </KpiGrid>

      <div className="grid gap-4 md:grid-cols-2">
        {businesses.map((b) => (
          <section key={b.id} data-business-card className={cn("flex flex-col gap-4 rounded-xl border bg-card p-5 shadow-sm shadow-primary/5", !b.active && "opacity-75")}>
            <div className="flex items-start gap-3">
              <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand text-white shadow-md shadow-primary/25">
                {b.type === "SHOP" ? <Store className="size-5" /> : <Truck className="size-5" />}
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="truncate text-base font-semibold">{b.name}</h2>
                <p className="text-xs text-muted-foreground">
                  {typeLabel(b.type)} · added {fmtDate(b.createdAt)}
                </p>
              </div>
              {b.active ? (
                <Badge className="border-emerald-500/25 bg-emerald-500/12 text-emerald-700 dark:text-emerald-400">On</Badge>
              ) : (
                <Badge variant="secondary">Off</Badge>
              )}
            </div>
            <dl className="grid gap-1.5 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">Logins</dt>
                <dd className="text-right text-xs break-all">
                  {b.users.length ? b.users.map((u) => `${u.email ?? u.username}${u.role === "STAFF" ? " (staff)" : ""}`).join(", ") : "none"}
                </dd>
              </div>
            </dl>
            <div className="mt-auto flex flex-wrap items-center gap-2 border-t pt-3">
              {b.active && <OpenBusinessButton id={b.id} />}
              {b.active && <ManageLoginsButton id={b.id} />}
              <EditLink href={buildHref("/businesses", sp, { edit: b.id })} label="Rename business" />
              <span className="ml-auto" />
              <ToggleBusinessButton id={b.id} active={b.active} />
            </div>
          </section>
        ))}
        {businesses.length === 0 && (
          <div className="rounded-xl border border-dashed bg-card/60 py-12 text-center text-sm text-muted-foreground md:col-span-2">
            No businesses yet. Create your first one to start.
          </div>
        )}
      </div>
      {!canAdd && (
        <p className="mt-5 text-sm text-muted-foreground">
          {state === "NONE"
            ? "You have no active plan yet. Choose a plan in "
            : state !== "ACTIVE"
              ? "Your plan has ended. Renew it in "
              : `Your plan allows ${limit} ${limit === 1 ? "business" : "businesses"}. To add more, upgrade in `}
          <Link href="/billing" className="font-medium text-primary hover:underline">Billing</Link>.
        </p>
      )}
    </>
  );
}
