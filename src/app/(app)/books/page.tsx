import { Suspense } from "react";
import type { Metadata } from "next";
import { requireOwner } from "@/lib/auth";
import { fresh } from "@/lib/request";
import { db } from "@/lib/db";
import { todayDate } from "@/lib/dates";
import { money } from "@/lib/money";
import { buildHref } from "@/lib/url";
import { ACCOUNT_GROUPS, fyStartOf, groupLabel, groupNature } from "@/lib/books-math";
import { depreciationFor } from "@/lib/books";
import { saveLedgerAccount } from "@/app/books-actions";
import { PageHeader, Panel, TableWrap, EmptyRow } from "@/components/layout/page";
import { SectionTabs } from "@/components/layout/section-tabs";
import { Loading } from "@/components/layout/loading";
import { EntryDialog } from "@/components/forms/entry-dialog";
import { EditLink } from "@/components/forms/row-actions";
import { LedgerAccountFields } from "@/components/books/books-fields";
import { DeleteBooksButton, ToggleAccountButton } from "@/components/books/books-row-actions";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Books" };

export default function Page({ searchParams }: PageProps<"/books">) {
  return (
    <Suspense fallback={<Loading />}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

const sideText = (n: number) => (n === 0 ? "-" : `${money(Math.abs(n))} ${n > 0 ? "Dr" : "Cr"}`);

async function Content({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await fresh();
  const sp = await searchParams;
  await requireOwner();
  const today = todayDate();
  const editId = typeof sp.edit === "string" ? Number.parseInt(sp.edit, 10) : NaN;
  const [accounts, debits, credits, dep] = await Promise.all([
    db.ledgerAccount.findMany({ orderBy: [{ group: "asc" }, { name: "asc" }] }),
    db.journal.groupBy({ by: ["debitAccountId"], where: { date: { lte: today } }, _sum: { amount: true }, _count: true }),
    db.journal.groupBy({ by: ["creditAccountId"], where: { date: { lte: today } }, _sum: { amount: true }, _count: true }),
    depreciationFor({ from: new Date(Date.UTC(2000, 0, 1)), to: today }),
  ]);
  const dr = new Map(debits.map((d) => [d.debitAccountId, { sum: Number(d._sum.amount ?? 0), count: d._count }]));
  const cr = new Map(credits.map((c) => [c.creditAccountId, { sum: Number(c._sum.amount ?? 0), count: c._count }]));
  const editRow = Number.isFinite(editId) ? accounts.find((a) => a.id === editId) : undefined;
  const order = (g: string) => ACCOUNT_GROUPS.findIndex((x) => x.value === g);
  const rows = [...accounts].sort((a, b) => order(a.group) - order(b.group) || a.name.localeCompare(b.name));
  const path = "/books";
  const fy = fyStartOf(today);

  return (
    <>
      <SectionTabs section="books" active="/books" />
      <PageHeader
        title="Books"
        description="Accounts besides clients, suppliers, stock and expenses: capital, drawings, loans, fixed assets, bank, and other income. Record movements between them with journal vouchers."
      >
        <EntryDialog title="New account" triggerLabel="New account" action={saveLedgerAccount}>
          <LedgerAccountFields />
        </EntryDialog>
      </PageHeader>
      {editRow && (
        <EntryDialog key={editRow.id} edit id={editRow.id} title="Edit account" action={saveLedgerAccount}>
          <LedgerAccountFields row={editRow} />
        </EntryDialog>
      )}
      <Panel title="Ledger accounts" description={`Balances today. Depreciation is charged on fixed assets each financial year (this one began ${fy.toISOString().slice(0, 10)}).`} contentClassName="px-0 md:px-2 lg:px-4">
        <TableWrap>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Account</TableHead>
                <TableHead>Group</TableHead>
                <TableHead className="text-right">Opening</TableHead>
                <TableHead className="text-right">Vouchers</TableHead>
                <TableHead className="text-right">Depreciation</TableHead>
                <TableHead className="text-right">Balance</TableHead>
                <TableHead className="w-40" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 && <EmptyRow cols={7} text="No accounts yet. Add your capital, bank accounts, loans and fixed assets to get a balance sheet." />}
              {rows.map((a) => {
                const opening = Number(a.openingBalance);
                const d = dr.get(a.id);
                const c = cr.get(a.id);
                const depn = dep.byAsset.get(a.id) ?? 0;
                const balance = opening + (d?.sum ?? 0) - (c?.sum ?? 0) - depn;
                const used = (d?.count ?? 0) + (c?.count ?? 0);
                const nature = groupNature(a.group);
                return (
                  <TableRow key={a.id} className={cn(!a.active && "opacity-60")} data-account={a.name}>
                    <TableCell className="font-medium">
                      {a.name}
                      {!a.active && (
                        <Badge variant="secondary" className="ml-2">
                          Inactive
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">{groupLabel(a.group)}</Badge>
                      {nature === "income" || nature === "expense" ? <span className="ml-2 text-xs text-muted-foreground">Profit and loss</span> : null}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{sideText(opening)}</TableCell>
                    <TableCell className="text-right tabular-nums">{used}</TableCell>
                    <TableCell className="text-right tabular-nums">{a.group === "FIXED_ASSET" ? `${Number(a.depreciationRate)}% / ${money(depn)}` : "-"}</TableCell>
                    <TableCell className="text-right font-medium tabular-nums" data-balance>
                      {sideText(Math.round(balance * 100) / 100)}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center justify-end">
                        <EditLink href={buildHref(path, sp, { edit: a.id })} />
                        <ToggleAccountButton id={a.id} active={a.active} />
                        {used === 0 && <DeleteBooksButton kind="account" id={a.id} />}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableWrap>
      </Panel>
    </>
  );
}
