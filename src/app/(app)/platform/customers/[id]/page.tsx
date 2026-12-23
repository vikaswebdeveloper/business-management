import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";
import { rawDb } from "@/lib/db-raw";
import { requirePlatform } from "@/lib/auth";
import { fresh } from "@/lib/request";
import { fmtDate, fmtDateTime } from "@/lib/dates";
import { addMonths, daysLeft, planByCode, rupeesText, subscriptionState } from "@/lib/plans";
import { BUSINESS_TYPES } from "@/lib/provision";
import { addFreeDays, markAdminVerified, saveOrgNote, sendAdminReset, setOrgActive, setOrgPlan } from "@/app/platform-actions";
import { PageHeader, Panel } from "@/components/layout/page";
import { Loading } from "@/components/layout/loading";
import { Field, TextAreaField, TextField } from "@/components/forms/fields";
import { ActionButton, ActionForm } from "@/components/platform/controls";
import { StateBadge } from "@/components/platform/state-badge";
import { Badge } from "@/components/ui/badge";
import { TOPIC_LABEL } from "@/lib/enquiry";
import { EMAIL_KIND, EMAIL_STATUS } from "@/lib/email-kinds";

export const metadata: Metadata = { title: "Customer" };

export default function Page({ params }: PageProps<"/platform/customers/[id]">) {
  return (
    <Suspense fallback={<Loading />}>
      <Content params={params} />
    </Suspense>
  );
}

function EmailStatus({ status }: { status: string }) {
  return <Badge variant={status === "SENT" ? "outline" : status === "FAILED" ? "destructive" : "secondary"}>{EMAIL_STATUS[status] ?? status}</Badge>;
}

const typeLabel = (t: string) => BUSINESS_TYPES.find((x) => x.value === t)?.label ?? t;
const isoDay = (d: Date) => d.toISOString().slice(0, 10);

async function Content({ params }: { params: Promise<{ id: string }> }) {
  await fresh();
  await requirePlatform();
  const id = Number.parseInt((await params).id, 10);
  if (!Number.isInteger(id)) notFound();
  const org = await rawDb.organization.findUnique({
    where: { id },
    include: {
      businesses: { orderBy: { id: "asc" }, include: { _count: { select: { users: true } } } },
      users: { where: { role: "ADMIN" }, orderBy: { id: "asc" } },
      orders: { where: { status: "PAID" }, orderBy: { paidAt: "desc" }, take: 20 },
    },
  });
  if (!org) notFound();
  // service records only: emails the service sent them and messages they sent you, matched by the administrator's address
  const addresses = org.users.flatMap((u) => [u.email, u.username]).filter((v): v is string => !!v && v.includes("@"));
  const [emails, messages] = await Promise.all([
    rawDb.emailLog.findMany({ where: { toAddress: { in: addresses } }, orderBy: { id: "desc" }, take: 20 }),
    rawDb.enquiry.findMany({ where: { email: { in: addresses } }, orderBy: { id: "desc" }, take: 20 }),
  ]);
  const audits = await rawDb.auditLog.findMany({ where: { entity: "organization", entityId: org.id }, orderBy: { id: "desc" }, take: 10, include: { user: { select: { name: true } } } });
  const state = subscriptionState(org.paidUntil);
  const left = org.paidUntil ? daysLeft(org.paidUntil) : 0;
  const suggestedEnd = isoDay(state === "ACTIVE" && org.paidUntil ? org.paidUntil : addMonths(new Date(), 1));

  return (
    <>
      <Link href="/platform" className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-primary">
        <ArrowLeft className="size-4" /> All customers
      </Link>
      <PageHeader title={org.name} description={`Customer since ${fmtDate(org.createdAt)}. You can manage the plan and the account here. Business data (clients, entries, reports) is private to the customer and is not shown.`}>
        <StateBadge state={state} suspended={!org.active} />
        <ActionButton
          action={setOrgActive}
          args={[org.id, !org.active]}
          label={org.active ? "Suspend customer" : "Switch customer on"}
          confirm={org.active ? "Suspend this customer? Nobody in it can log in until you switch it on again. No data is deleted." : undefined}
        />
      </PageHeader>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Plan">
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm" data-plan-summary>
            <dt className="text-muted-foreground">Plan</dt>
            <dd className="font-medium">{org.planCode === "CUSTOM" ? "Custom" : (planByCode(org.planCode)?.name ?? "None")}</dd>
            <dt className="text-muted-foreground">Businesses allowed</dt>
            <dd className="font-medium">{org.businessLimit}</dd>
            <dt className="text-muted-foreground">{state === "ACTIVE" ? "Valid until" : "Ended on"}</dt>
            <dd className="font-medium">{org.paidUntil ? `${fmtDate(org.paidUntil)}${state === "ACTIVE" ? ` (${left} days left)` : ""}` : "-"}</dd>
          </dl>
          <div className="mt-5 grid gap-5 border-t pt-4">
            <ActionForm action={setOrgPlan} submitLabel="Set plan" className="grid gap-3 sm:grid-cols-2">
              <input type="hidden" name="orgId" value={org.id} />
              <TextField name="businessLimit" label="Businesses allowed" required inputMode="numeric" defaultValue={Math.max(org.businessLimit, 1)} />
              <Field label="Plan ends on" required htmlFor="f-paidUntil">
                <input id="f-paidUntil" name="paidUntil" type="date" defaultValue={suggestedEnd} className="h-9 w-full rounded-lg border bg-background px-3 text-sm" />
              </Field>
              <TextField name="reason" label="Reason (saved in the log)" required full placeholder="For example: custom plan agreed by phone" />
            </ActionForm>
            <ActionForm action={addFreeDays} submitLabel="Add free days" variant="outline" className="grid items-end gap-3 sm:grid-cols-[8rem_auto]">
              <input type="hidden" name="orgId" value={org.id} />
              <TextField name="days" label="Free days" required inputMode="numeric" defaultValue="7" />
            </ActionForm>
          </div>
        </Panel>

        <Panel title="Administrator">
          {org.users.length === 0 && <p className="text-sm text-muted-foreground">No administrator.</p>}
          <ul className="grid gap-3">
            {org.users.map((u) => (
              <li key={u.id} className="rounded-lg border p-3 text-sm" data-admin={u.username}>
                <div className="font-medium">{u.name}</div>
                <div className="text-muted-foreground">{u.email ?? u.username}{u.phone ? ` · ${u.phone}` : ""}</div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {u.email ? (u.emailVerifiedAt ? <Badge variant="outline">Email confirmed</Badge> : <Badge variant="secondary">Email not confirmed</Badge>) : <Badge variant="secondary">No email</Badge>}
                  {!u.active && <Badge variant="destructive">Switched off</Badge>}
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {u.email && <ActionButton action={sendAdminReset} args={[org.id]} label="Send password reset email" confirm={`Email a password reset link to ${u.email}?`} />}
                  {u.email && !u.emailVerifiedAt && <ActionButton action={markAdminVerified} args={[u.id]} label="Confirm email by hand" confirm="Only do this after checking who they are, for example by phone." />}
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-5 border-t pt-4">
            <ActionForm action={saveOrgNote} submitLabel="Save note">
              <input type="hidden" name="orgId" value={org.id} />
              <TextAreaField name="note" label="Private note (only you can see it)" rows={3} defaultValue={org.internalNote} />
            </ActionForm>
          </div>
        </Panel>

        <Panel title={`Businesses (${org.businesses.length})`}>
          {org.businesses.length === 0 ? (
            <p className="text-sm text-muted-foreground">No businesses yet.</p>
          ) : (
            <ul className="divide-y text-sm">
              {org.businesses.map((b) => (
                <li key={b.id} className="flex flex-wrap items-center gap-2 py-2">
                  <span className="font-medium">{b.name}</span>
                  <span className="text-muted-foreground">{typeLabel(b.type)} · {b._count.users} {b._count.users === 1 ? "login" : "logins"}</span>
                  {!b.active && <Badge variant="secondary" className="ml-auto">Switched off</Badge>}
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Payments">
          {org.orders.length === 0 ? (
            <p className="text-sm text-muted-foreground">No payments yet.</p>
          ) : (
            <ul className="divide-y text-sm" data-customer-payments>
              {org.orders.map((o) => (
                <li key={o.id} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 py-2">
                  <span className="font-medium tabular-nums">{rupeesText(o.amountPaise)}</span>
                  <span>{planByCode(o.planCode)?.name ?? o.planCode}</span>
                  <span className="ml-auto text-muted-foreground">{o.paidAt ? fmtDate(o.paidAt) : ""}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Panel title="Emails sent to this customer">
          {emails.length === 0 ? (
            <p className="text-sm text-muted-foreground">No emails yet.</p>
          ) : (
            <ul className="divide-y text-sm" data-customer-emails>
              {emails.map((m) => (
                <li key={m.id} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 py-2">
                  <span className="font-medium">{EMAIL_KIND[m.kind] ?? m.kind}</span>
                  <EmailStatus status={m.status} />
                  <span className="ml-auto text-muted-foreground">{fmtDateTime(m.createdAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Messages from this customer">
          {messages.length === 0 ? (
            <p className="text-sm text-muted-foreground">No messages.</p>
          ) : (
            <ul className="divide-y text-sm" data-customer-messages>
              {messages.map((q) => (
                <li key={q.id} className="py-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{TOPIC_LABEL[q.topic] ?? q.topic}</span>
                    {q.status === "OPEN" ? <Badge variant="secondary">Open</Badge> : <Badge variant="outline">Done</Badge>}
                    <span className="ml-auto text-xs text-muted-foreground">{fmtDateTime(q.createdAt)}</span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-muted-foreground">{q.message}</p>
                </li>
              ))}
            </ul>
          )}
          <Link href="/platform/queries" className="mt-3 inline-block text-sm text-primary hover:underline">
            All messages
          </Link>
        </Panel>
      </div>

      <Panel title="Recent changes" className="mt-4">
        {audits.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing yet.</p>
        ) : (
          <ul className="divide-y text-sm">
            {audits.map((a) => (
              <li key={a.id} className="py-2">
                <span>{a.summary}</span>
                <span className="block text-xs text-muted-foreground">{a.user?.name ?? "System"} · {fmtDateTime(a.at)}</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}
