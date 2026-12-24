import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { requireOwner } from "@/lib/auth";
import { fresh } from "@/lib/request";
import { pageInfo } from "@/lib/paginate";
import { fmtDate, toISODate, todayDate } from "@/lib/dates";
import { OPTION_KINDS } from "@/lib/constants";
import { rawDb } from "@/lib/db-raw";
import { getBusiness, getOptions } from "@/lib/queries";
import { money, money2, qty } from "@/lib/money";
import { buildHref } from "@/lib/url";
import { saveItem, saveParty, createUser, updateUser } from "@/app/actions";
import { PageHeader, Panel, EmptyRow, TableWrap } from "@/components/layout/page";
import { SectionTabs } from "@/components/layout/section-tabs";
import { Pagination } from "@/components/layout/pagination";
import { Loading } from "@/components/layout/loading";
import { UnderlineTabs } from "@/components/layout/segmented";
import { EntryDialog } from "@/components/forms/entry-dialog";
import { Field, TextField } from "@/components/forms/fields";
import { FancySelect } from "@/components/forms/fancy-select";
import { ItemFields, PartyFields } from "@/components/forms/entity-fields";
import { EditLink, ToggleActiveButton } from "@/components/forms/row-actions";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AddOptionForm, BusinessForm } from "./business-form";
import { ShareLinksToggle } from "@/components/share/share-links-toggle";
import { SHARE_LINKS_KEY, shareLinksOn } from "@/lib/share-link-server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Settings" };

export default function Page({ searchParams }: PageProps<"/settings">) {
  return (
    <Suspense fallback={<Loading />}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

const TABS = [
  { key: "business", label: "Business" },
  { key: "lists", label: "Lists & types" },
  { key: "items", label: "Items" },
  { key: "clients", label: "Clients" },
  { key: "suppliers", label: "Suppliers" },
  { key: "users", label: "Users" },
];

async function Content({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await fresh();
  const sp = await searchParams;
  const me = await requireOwner();
  const tab = TABS.some((t) => t.key === sp.tab) ? (sp.tab as string) : "business";
  const path = "/settings";
  const editId = typeof sp.edit === "string" ? Number.parseInt(sp.edit, 10) : NaN;

  return (
    <>
      <SectionTabs section="settings" active="/settings" />
      <PageHeader title="Settings" description="Business details, lists, price list (Items), clients, suppliers and users. Product prices are fixed here, so daily entries fill them in automatically." />
      <UnderlineTabs
        items={TABS.map((t) => ({
          href: buildHref(path, {}, { tab: t.key === "business" ? null : t.key }),
          label: t.label,
          active: tab === t.key,
        }))}
      />
      {tab === "business" && <BusinessTab trips={me.business.trips} />}
      {tab === "lists" && <ListsTab trips={me.business.trips} />}
      {tab === "items" && <ItemsTab sp={sp} editId={editId} path={path} />}
      {(tab === "clients" || tab === "suppliers") && <PartiesTab type={tab === "clients" ? "CLIENT" : "SUPPLIER"} sp={sp} editId={editId} path={path} />}
      {tab === "users" && <UsersTab sp={sp} editId={editId} path={path} meId={me.id} businessId={me.business.id} />}
    </>
  );
}

async function BusinessTab({ trips }: { trips: boolean }) {
  const [b, links] = await Promise.all([getBusiness(), db.setting.findFirst({ where: { key: SHARE_LINKS_KEY } })]);
  return (
    <>
      <Panel title="Business details" description="Shown on invoices, challans and statements.">
        <BusinessForm values={b} trips={trips} />
      </Panel>
      <Panel title="Sharing on WhatsApp" className="mt-5">
        <ShareLinksToggle on={shareLinksOn(links?.value)} />
      </Panel>
    </>
  );
}

async function ListsTab({ trips }: { trips: boolean }) {
  // places (from / to) only matter when the business records trips
  const lists = await Promise.all(OPTION_KINDS.filter((k) => k.kind !== "PLACE" || trips).map(async (k) => ({ ...k, rows: await getOptions(k.kind, { includeInactive: true }) })));
  return (
    <div className="grid items-start gap-5 md:grid-cols-2 xl:grid-cols-3">
      {lists.map((l) => (
        <Panel key={l.kind} title={l.title}>
          <ul className="grid gap-1">
            {l.rows.map((o) => (
              <li key={o.id} className="flex items-center justify-between gap-2 rounded-lg px-2 py-1 text-sm hover:bg-muted/60">
                <span className={cn(!o.active && "text-muted-foreground line-through")}>{o.name}</span>
                <ToggleActiveButton entity="option" id={o.id} active={o.active} />
              </li>
            ))}
            {l.rows.length === 0 && <li className="text-sm text-muted-foreground">Nothing yet.</li>}
          </ul>
          <AddOptionForm kind={l.kind} singular={l.singular} />
        </Panel>
      ))}
    </div>
  );
}

type SubProps = { sp: Record<string, string | string[] | undefined>; editId: number; path: string };

async function ItemsTab({ sp, editId, path }: SubProps) {
  const total = await db.item.count();
  const info = pageInfo(total, sp);
  const [rows, units, editRow] = await Promise.all([
    db.item.findMany({ orderBy: { name: "asc" }, skip: info.skip, take: info.take }),
    getOptions("UNIT", { includeInactive: true }),
    Number.isFinite(editId) ? db.item.findUnique({ where: { id: editId } }) : Promise.resolve(null),
  ]);
  return (
    <>
      <div className="mb-4 flex justify-end">
        <EntryDialog title="New item" triggerLabel="Item" action={saveItem}>
          <ItemFields units={units.filter((u) => u.active)} />
          <p className="text-xs text-muted-foreground sm:col-span-2">Stock starts at zero. To enter stock you already have, add a Stock adjustment (Count correction, add to stock) or a purchase entry.</p>
        </EntryDialog>
      </div>
      {editRow && (
        <EntryDialog key={editRow.id} edit id={editRow.id} title="Edit item" action={saveItem}>
          <ItemFields units={units.filter((u) => u.active || u.name === editRow.unit)} row={editRow} />
        </EntryDialog>
      )}
      <Panel contentClassName="px-0 md:px-2 lg:px-4">
        <TableWrap>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                {/* the less important columns hide between tablet and wide desktop, where the table would not fit */}
                <TableHead className="md:max-xl:hidden">Unit</TableHead>
                <TableHead>HSN</TableHead>
                <TableHead className="text-right">GST</TableHead>
                <TableHead className="text-right">Selling price</TableHead>
                <TableHead className="text-right">Purchase price</TableHead>
                <TableHead className="text-right md:max-xl:hidden">Low-stock level</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="w-32" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 && <EmptyRow cols={9} text="No items yet." />}
              {rows.map((r) => (
                <TableRow key={r.id} className={cn(!r.active && "opacity-60")}>
                  <TableCell className="font-medium">{r.name}</TableCell>
                  <TableCell className="md:max-xl:hidden">{r.unit}</TableCell>
                  <TableCell className="font-mono text-xs" data-hsn>{r.hsn ?? <span className="text-muted-foreground">-</span>}</TableCell>
                  <TableCell className="text-right tabular-nums" data-gst-rate>
                    {r.taxability === "TAXABLE" ? `${Number(r.gstRate)}%` : r.taxability === "NIL" ? "Nil" : r.taxability === "EXEMPT" ? "Exempt" : "Non-GST"}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{money2(r.defaultRate)}</TableCell>
                  <TableCell className="text-right tabular-nums">{money2(r.purchaseRate)}</TableCell>
                  <TableCell className="text-right tabular-nums md:max-xl:hidden">{qty(r.lowStockLevel)}</TableCell>
                  <TableCell>{r.active ? <Badge variant="outline">Active</Badge> : <Badge variant="secondary">Inactive</Badge>}</TableCell>
                  <TableCell>
                    <div className="flex items-center justify-end">
                      <EditLink href={buildHref(path, sp, { edit: r.id })} />
                      <ToggleActiveButton entity="item" id={r.id} active={r.active} />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableWrap>
        <Pagination info={info} path={path} sp={sp} />
      </Panel>
    </>
  );
}

async function PartiesTab({ type, sp, editId, path }: SubProps & { type: "CLIENT" | "SUPPLIER" }) {
  const isClient = type === "CLIENT";
  const total = await db.party.count({ where: { type } });
  const info = pageInfo(total, sp);
  const [rows, states, editRow] = await Promise.all([
    db.party.findMany({ where: { type }, orderBy: { name: "asc" }, skip: info.skip, take: info.take }),
    getOptions("STATE", { includeInactive: true }),
    Number.isFinite(editId) ? db.party.findUnique({ where: { id: editId } }) : Promise.resolve(null),
  ]);
  const label = isClient ? "Client" : "Supplier";
  return (
    <>
      <div className="mb-4 flex justify-end">
        <EntryDialog title={`New ${label.toLowerCase()}`} triggerLabel={label} action={saveParty}>
          <PartyFields type={type} states={states.filter((s) => s.active)} />
        </EntryDialog>
      </div>
      {editRow && editRow.type === type && (
        <EntryDialog key={editRow.id} edit id={editRow.id} title={`Edit ${label.toLowerCase()}`} action={saveParty}>
          <PartyFields type={type} states={states.filter((s) => s.active || s.name === editRow.state)} row={editRow} />
        </EntryDialog>
      )}
      <Panel contentClassName="px-0 md:px-2 lg:px-4">
        <TableWrap>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead className="md:max-xl:hidden">Phone</TableHead>
                <TableHead>City / State</TableHead>
                <TableHead>GSTIN</TableHead>
                <TableHead className="text-right md:max-xl:hidden">Opening balance</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="w-32" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 && <EmptyRow cols={7} text={`No ${label.toLowerCase()}s yet.`} />}
              {rows.map((r) => (
                <TableRow key={r.id} className={cn(!r.active && "opacity-60")}>
                  <TableCell>
                    <Link href={`/ledger/${r.id}`} className="font-medium hover:text-primary hover:underline">
                      {r.name}
                    </Link>
                  </TableCell>
                  <TableCell className="md:max-xl:hidden">{r.phone}</TableCell>
                  <TableCell>{[r.city, r.state].filter(Boolean).join(", ")}</TableCell>
                  <TableCell className="font-mono text-xs" data-gstin>{r.gstin ?? <span className="font-sans text-muted-foreground">Unregistered</span>}</TableCell>
                  <TableCell className="text-right tabular-nums md:max-xl:hidden">{money(r.openingBalance)}</TableCell>
                  <TableCell>{r.active ? <Badge variant="outline">Active</Badge> : <Badge variant="secondary">Inactive</Badge>}</TableCell>
                  <TableCell>
                    <div className="flex items-center justify-end">
                      <EditLink href={buildHref(path, sp, { edit: r.id })} />
                      <ToggleActiveButton entity="party" id={r.id} active={r.active} />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableWrap>
        <Pagination info={info} path={path} sp={sp} />
      </Panel>
    </>
  );
}

const ROLE_OPTIONS = [
  { value: "STAFF", label: "Staff - add entries only" },
  { value: "OWNER", label: "Owner - full access" },
];

async function UsersTab({ sp, editId, path, meId, businessId }: SubProps & { meId: number; businessId: number }) {
  const mine = { businessId, role: { in: ["OWNER", "STAFF"] } };
  const total = await rawDb.user.count({ where: mine });
  const info = pageInfo(total, sp);
  const [rows, editRow] = await Promise.all([
    rawDb.user.findMany({ where: mine, orderBy: { name: "asc" }, skip: info.skip, take: info.take }),
    Number.isFinite(editId) ? rawDb.user.findFirst({ where: { id: editId, ...mine } }) : Promise.resolve(null),
  ]);
  void todayDate;
  void toISODate;
  return (
    <>
      <div className="mb-4 flex justify-end">
        <EntryDialog title="New login" triggerLabel="New login" action={createUser}>
          <TextField name="name" label="Full name" required />
          <TextField name="email" label="Email" type="email" required hint="They log in with this email and can reset their password with it" />
          <Field label="Role" htmlFor="f-role">
            <FancySelect name="role" options={ROLE_OPTIONS} defaultValue="STAFF" />
          </Field>
          <TextField name="password" label="Password" type="password" required hint="At least 10 characters with letters and numbers" />
        </EntryDialog>
      </div>
      {editRow && (
        <EntryDialog key={editRow.id} edit id={editRow.id} title={`Edit login ${editRow.email ?? editRow.username}`} action={updateUser}>
          <TextField name="name" label="Full name" required defaultValue={editRow.name} />
          <Field label="Role" htmlFor="f-role">
            <FancySelect name="role" options={ROLE_OPTIONS} defaultValue={editRow.role} />
          </Field>
          <TextField name="password" label="New password" type="password" hint="Leave empty to keep the current one. Changing it logs that user out." />
          <label className="flex items-center gap-2 self-end pb-2 text-sm">
            <input type="checkbox" name="active" defaultChecked={editRow.active} className="size-4 accent-[var(--primary)]" />
            Active
          </label>
        </EntryDialog>
      )}
      <Panel contentClassName="px-0 md:px-2 lg:px-4">
        <TableWrap>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Added</TableHead>
                <TableHead className="w-16" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="font-medium">
                    {r.name}
                    {r.id === meId && <span className="ml-1 text-xs text-muted-foreground">(you)</span>}
                  </TableCell>
                  <TableCell data-login className="text-xs break-all">{r.email ?? r.username}</TableCell>
                  <TableCell>
                    <Badge variant={r.role === "OWNER" ? "secondary" : "outline"}>{r.role === "OWNER" ? "Owner" : "Staff"}</Badge>
                  </TableCell>
                  <TableCell>{r.active ? <Badge variant="outline">Active</Badge> : <Badge variant="secondary">Inactive</Badge>}</TableCell>
                  <TableCell className="tabular-nums">{fmtDate(r.createdAt)}</TableCell>
                  <TableCell>
                    <div className="flex items-center justify-end">
                      <EditLink href={buildHref(path, sp, { edit: r.id })} />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableWrap>
        <Pagination info={info} path={path} sp={sp} />
      </Panel>
    </>
  );
}
