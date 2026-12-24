import { Suspense } from "react";
import type { Metadata } from "next";
import { requireOwner } from "@/lib/auth";
import { requestRange } from "@/lib/request";
import { db } from "@/lib/db";
import { pagedRows } from "@/lib/paged";
import { fmtDate, toISODate } from "@/lib/dates";
import { money } from "@/lib/money";
import { buildHref } from "@/lib/url";
import { groupLabel } from "@/lib/books-math";
import { saveJournal } from "@/app/books-actions";
import { PageHeader } from "@/components/layout/page";
import { SectionTabs } from "@/components/layout/section-tabs";
import { DateRangeFilter } from "@/components/layout/date-range-filter";
import { Pagination } from "@/components/layout/pagination";
import { Loading } from "@/components/layout/loading";
import { EntryDialog } from "@/components/forms/entry-dialog";
import { EditLink } from "@/components/forms/row-actions";
import { JournalFields } from "@/components/books/books-fields";
import { DeleteBooksButton } from "@/components/books/books-row-actions";
import { RecordCard, RecordList } from "@/components/layout/record-card";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import Link from "next/link";

export const metadata: Metadata = { title: "Journal vouchers" };

export default function Page({ searchParams }: PageProps<"/books/journal">) {
  return (
    <Suspense fallback={<Loading />}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

async function Content({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { sp, range, today } = await requestRange(searchParams);
  await requireOwner();
  const where = { date: { gte: range.from, lte: range.to } };
  const editId = typeof sp.edit === "string" ? Number.parseInt(sp.edit, 10) : NaN;
  const [paged, accounts, editRow] = await Promise.all([
    pagedRows(sp, () => db.journal.count({ where }), (skip, take) =>
      db.journal.findMany({
        where,
        orderBy: [{ date: "desc" }, { id: "desc" }],
        skip,
        take,
        include: { debitAccount: true, creditAccount: true },
      })),
    db.ledgerAccount.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, group: true, active: true } }),
    Number.isFinite(editId) ? db.journal.findFirst({ where: { id: editId } }) : Promise.resolve(null),
  ]);
  const { rows, info } = paged;
  const todayIso = toISODate(today);
  const path = "/books/journal";
  const active = accounts.filter((a) => a.active);

  return (
    <>
      <SectionTabs section="books" active={path} />
      <PageHeader title="Journal vouchers" description="Money moving between accounts: capital brought in, loans, assets bought, interest or other income received.">
        <DateRangeFilter from={toISODate(range.from)} to={toISODate(range.to)} today={todayIso} />
        {accounts.length >= 2 ? (
          <EntryDialog title="New journal voucher" triggerLabel="New voucher" action={saveJournal}>
            <JournalFields today={todayIso} accounts={active} />
          </EntryDialog>
        ) : (
          <Link href="/books" className={buttonVariants({ variant: "outline" })}>
            Add accounts first
          </Link>
        )}
      </PageHeader>
      {editRow && (
        <EntryDialog key={editRow.id} edit id={editRow.id} title="Edit journal voucher" action={saveJournal}>
          <JournalFields
            today={todayIso}
            accounts={accounts.filter((a) => a.active || a.id === editRow.debitAccountId || a.id === editRow.creditAccountId)}
            row={editRow}
          />
        </EntryDialog>
      )}
      <RecordList count={rows.length} empty="No journal vouchers in this period.">
        {rows.map((j) => (
          <RecordCard
            key={j.id}
            tone="violet"
            title={`${j.debitAccount.name} Dr / ${j.creditAccount.name} Cr`}
            subtitle={fmtDate(j.date)}
            badges={
              <>
                <Badge variant="outline">{groupLabel(j.debitAccount.group)}</Badge>
                <Badge variant="outline">{groupLabel(j.creditAccount.group)}</Badge>
              </>
            }
            amount={money(j.amount)}
            details={[
              { label: "Debit", value: j.debitAccount.name },
              { label: "Credit", value: j.creditAccount.name },
              { label: "Narration", value: j.note, full: true },
            ]}
            actions={
              <>
                <EditLink href={buildHref(path, sp, { edit: j.id })} />
                <DeleteBooksButton kind="journal" id={j.id} />
              </>
            }
          />
        ))}
      </RecordList>
      <Pagination info={info} path={path} sp={sp} />
    </>
  );
}
