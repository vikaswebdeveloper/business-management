import { Suspense } from "react";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { requireOwner } from "@/lib/auth";
import { fresh } from "@/lib/request";
import { pagedRows } from "@/lib/paged";
import { fmtDate, fmtDateTime } from "@/lib/dates";
import { ENTITY_LABEL } from "@/lib/constants";
import { buildHref } from "@/lib/url";
import { PageHeader, Panel, EmptyRow, TableWrap } from "@/components/layout/page";
import { SectionTabs } from "@/components/layout/section-tabs";
import { Pagination } from "@/components/layout/pagination";
import { Loading } from "@/components/layout/loading";
import { Segmented } from "@/components/layout/segmented";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata: Metadata = { title: "Activity log" };

export default function Page({ searchParams }: PageProps<"/activity">) {
  return (
    <Suspense fallback={<Loading />}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

const FIELD_LABELS: Record<string, string> = {
  date: "Date",
  partyId: "Party",
  typeId: "Type",
  amount: "Amount",
  freight: "Freight",
  truckNo: "Vehicle no.",
  driverName: "Driver",
  fromPlace: "From",
  toPlace: "To",
  billNo: "Bill no.",
  note: "Note",
  challanNo: "Challan no.",
  status: "Status",
  modeId: "Mode",
  termId: "Terms",
  reference: "Reference",
  chequeNo: "Cheque no.",
  chequeDate: "Cheque date",
  bankName: "Bank",
  chequeStatus: "Cheque status",
  categoryId: "Category",
  paidTo: "Paid to",
  staffId: "Staff member",
  kind: "Payment type",
  itemId: "Item",
  quantity: "Quantity",
  rate: "Rate",
  reason: "Reason",
  direction: "Direction",
  items: "Items",
  name: "Name",
  phone: "Phone",
  city: "City",
  state: "State",
  address: "Address",
  openingBalance: "Opening balance",
  creditDays: "Credit days",
  unit: "Unit",
  defaultRate: "Default rate",
  lowStockLevel: "Low-stock level",
  active: "Active",
  role: "Role",
  wageType: "Wage type",
  wageAmount: "Wage",
  joinDate: "Joining date",
  username: "Login email",
};

const REF_KEYS = ["partyId", "itemId", "typeId", "modeId", "termId", "categoryId", "staffId"] as const;
const DELETE_FACTS = ["date", "partyId", "itemId", "items", "quantity", "rate", "amount", "freight", "reference", "billNo", "challanNo", "note"];

type Lookups = Record<string, Map<number, string>>;

function parse(s: string | null): Record<string, unknown> | null {
  if (!s) return null;
  try {
    const v = JSON.parse(s);
    return v && typeof v === "object" ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function show(key: string, v: unknown, look: Lookups): string {
  if (v === null || v === undefined || v === "") return "(empty)";
  if ((REF_KEYS as readonly string[]).includes(key)) {
    const group = key === "partyId" ? "party" : key === "itemId" ? "item" : key === "staffId" ? "staff" : "option";
    return look[group]?.get(Number(v)) ?? `#${v}`;
  }
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v)) return fmtDate(v.slice(0, 10) + "T00:00:00.000Z");
  return String(v);
}

async function Content({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await fresh();
  const sp = await searchParams;
  await requireOwner();
  const filter = sp.filter === "changes" || sp.filter === "logins" ? sp.filter : "";
  const where =
    filter === "changes" ? { action: { in: ["UPDATE", "DELETE"] } } : filter === "logins" ? { action: "LOGIN" } : {};
  const { rows, info } = await pagedRows(
    sp,
    () => db.auditLog.count({ where }),
    (skip, take) => db.auditLog.findMany({ where, orderBy: [{ at: "desc" }, { id: "desc" }], skip, take, include: { user: true } }),
  );

  const ids: Record<string, Set<number>> = { party: new Set(), item: new Set(), staff: new Set(), option: new Set() };
  const parsed = rows.map((r) => ({ before: parse(r.before), after: parse(r.after) }));
  for (const p of parsed)
    for (const obj of [p.before, p.after])
      if (obj)
        for (const k of REF_KEYS)
          if (obj[k] !== undefined && obj[k] !== null) {
            const g = k === "partyId" ? "party" : k === "itemId" ? "item" : k === "staffId" ? "staff" : "option";
            ids[g].add(Number(obj[k]));
          }
  const [parties, items, staff, options] = await Promise.all([
    db.party.findMany({ where: { id: { in: [...ids.party] } }, select: { id: true, name: true } }),
    db.item.findMany({ where: { id: { in: [...ids.item] } }, select: { id: true, name: true } }),
    db.staff.findMany({ where: { id: { in: [...ids.staff] } }, select: { id: true, name: true } }),
    db.option.findMany({ where: { id: { in: [...ids.option] } }, select: { id: true, name: true } }),
  ]);
  const look: Lookups = {
    party: new Map(parties.map((x) => [x.id, x.name])),
    item: new Map(items.map((x) => [x.id, x.name])),
    staff: new Map(staff.map((x) => [x.id, x.name])),
    option: new Map(options.map((x) => [x.id, x.name])),
  };

  const path = "/activity";
  return (
    <>
      <SectionTabs section="settings" active="/activity" />
      <PageHeader title="Activity log" description="Every change made in the app - who did what and when. Edits show what changed.">
        <Segmented
          items={[
            { href: buildHref(path, sp, { filter: null }, ["page"]), label: "All", active: filter === "" },
            { href: buildHref(path, sp, { filter: "changes" }, ["page"]), label: "Edits & deletes", active: filter === "changes" },
            { href: buildHref(path, sp, { filter: "logins" }, ["page"]), label: "Logins", active: filter === "logins" },
          ]}
        />
      </PageHeader>
      <Panel contentClassName="px-0 md:px-2 lg:px-4">
        <TableWrap>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>When</TableHead>
                <TableHead>Who</TableHead>
                <TableHead>Action</TableHead>
                <TableHead>What</TableHead>
                <TableHead>Details</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 && <EmptyRow cols={5} text="Nothing logged yet." />}
              {rows.map((r, i) => {
                const { before, after } = parsed[i];
                const changes: { field: string; from: string; to: string }[] = [];
                if (r.action === "UPDATE" && before && after) {
                  for (const k of Object.keys(after)) {
                    if (k === "id") continue;
                    const a = JSON.stringify(before[k] ?? null);
                    const b = JSON.stringify(after[k] ?? null);
                    if (a !== b) changes.push({ field: FIELD_LABELS[k] ?? k, from: show(k, before[k], look), to: show(k, after[k], look) });
                  }
                }
                const facts: string[] = [];
                if (r.action === "DELETE" && before) {
                  for (const k of DELETE_FACTS) if (before[k] !== undefined && before[k] !== null && before[k] !== "") facts.push(`${FIELD_LABELS[k] ?? k}: ${show(k, before[k], look)}`);
                }
                return (
                  <TableRow key={r.id}>
                    <TableCell className="tabular-nums">{fmtDateTime(r.at)}</TableCell>
                    <TableCell>{r.user?.name ?? "-"}</TableCell>
                    <TableCell>
                      <Badge variant={r.action === "DELETE" ? "destructive" : r.action === "UPDATE" ? "secondary" : "outline"}>
                        {r.action.charAt(0) + r.action.slice(1).toLowerCase()}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {ENTITY_LABEL[r.entity] ?? r.entity}
                      {r.entityId ? ` #${r.entityId}` : ""}
                    </TableCell>
                    <TableCell className="max-w-xl whitespace-normal">
                      <div>{r.summary}</div>
                      {changes.length > 0 && (
                        <ul className="mt-1 grid gap-0.5 text-xs text-muted-foreground">
                          {changes.map((c) => (
                            <li key={c.field}>
                              <span className="font-medium text-foreground">{c.field}:</span> {c.from} → {c.to}
                            </li>
                          ))}
                        </ul>
                      )}
                      {facts.length > 0 && <div className="mt-1 text-xs text-muted-foreground">{facts.join(" · ")}</div>}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableWrap>
        <Pagination info={info} path={path} sp={sp} />
      </Panel>
    </>
  );
}
