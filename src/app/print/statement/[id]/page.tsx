import { Suspense } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { requireOwner } from "@/lib/auth";
import { fresh } from "@/lib/request";
import { getBusiness, getStatement } from "@/lib/queries";
import { getStatementGoods } from "@/lib/statement-goods";
import { shortParticulars } from "@/lib/statement-particulars";
import { fmtDate, todayDate } from "@/lib/dates";
import { PrintShell } from "@/components/print/print-shell";
import { StatementSheet } from "@/components/print/document-sheet";

export const metadata: Metadata = { title: "Account statement" };

export default function Page({ params }: PageProps<"/print/statement/[id]">) {
  return (
    <Suspense fallback={<div className="p-6 text-sm">Loading…</div>}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: { params: Promise<{ id: string }> }) {
  await fresh();
  const { id } = await params;
  await requireOwner();
  const n = Number.parseInt(id, 10);
  if (!Number.isFinite(n)) notFound();
  const [st, business, clientGoods, supplierGoods] = await Promise.all([getStatement(n), getBusiness(), getStatementGoods(n, true), getStatementGoods(n, false)]);
  if (!st) notFound();
  const goods = st.isClient ? clientGoods : supplierGoods;
  const debit = st.entries.reduce((s, e) => s + e.debit, 0);
  const credit = st.entries.reduce((s, e) => s + e.credit, 0);
  return (
    <PrintShell toolbarTitle="Account statement - print or save as PDF">
      <StatementSheet
        business={business}
        isClient={st.isClient}
        party={st.party}
        asOn={fmtDate(todayDate())}
        summary={{ opening: st.opening, billed: st.billed, paid: st.paid + st.returns, balance: st.balance }}
        rows={st.entries.map((e) => ({
          date: fmtDate(e.date),
          particulars: shortParticulars(e, goods),
          debit: e.debit,
          credit: e.credit,
          balance: e.balance,
        }))}
        totals={{ debit, credit, balance: st.balance }}
      />
    </PrintShell>
  );
}
