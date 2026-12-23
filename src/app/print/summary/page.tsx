import { Suspense } from "react";
import type { Metadata } from "next";
import { requireOwner } from "@/lib/auth";
import { fresh } from "@/lib/request";
import { getBusiness } from "@/lib/queries";
import { getDefaultedReport } from "@/lib/summary";
import { fmtDate } from "@/lib/dates";
import { money2 } from "@/lib/money";
import { PrintShell } from "@/components/print/print-shell";

export const metadata: Metadata = { title: "Summary" };

export default function Page({ searchParams }: PageProps<"/print/summary">) {
  return (
    <Suspense fallback={<div className="p-6 text-sm">Loading…</div>}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

async function Content({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await fresh();
  await requireOwner();
  const [{ p, report: r }, business] = await Promise.all([getDefaultedReport(await searchParams), getBusiness()]);
  const s = r.summary;
  const th = "border border-neutral-300 bg-indigo-50 px-2 py-1.5 text-left text-xs font-semibold text-indigo-900 uppercase";
  const td = "border border-neutral-300 px-2 py-1.5";
  const box = (k: string, v: number) => (
    <div className="rounded-lg border border-neutral-300 p-2">
      <div className="text-[10px] font-semibold tracking-wider text-neutral-500 uppercase">{k}</div>
      <div className="mt-0.5 text-base font-semibold tabular-nums">{money2(v)}</div>
    </div>
  );
  return (
    <PrintShell toolbarTitle="Summary - print or save as PDF">
      <div data-sheet className="mx-auto w-full max-w-[210mm] bg-white p-[12mm] text-[13px] text-neutral-900 shadow-xl print:max-w-none print:p-0 print:shadow-none">
        <div className="flex items-start justify-between border-b-2 border-indigo-600 pb-4">
          <div>
            <div className="text-xl font-bold text-indigo-700">{business.businessName}</div>
            {business.address && <div>{business.address}</div>}
          </div>
          <div className="text-right">
            <div className="inline-block rounded-md bg-indigo-600 px-3 py-1 text-sm font-semibold tracking-wide text-white uppercase">
              {p.mode === "day" ? "Daily summary" : "Monthly summary"}
            </div>
            <div className="mt-1 font-medium">{p.label}</div>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-4 gap-2">
          {box("Sales", s.sales)}
          {box("Cost of goods sold", s.cogs)}
          {box("Gross profit", s.grossProfit)}
          {box("Running costs", s.freight + s.stockLoss + s.expenses + s.staff)}
          {box("Net profit", s.netProfit)}
          {box("Purchases", s.purchases)}
          {box("Cash received", r.payIn.total)}
          {box("Paid to suppliers", r.payOut.total)}
        </div>
        <h2 className="mt-5 mb-1 text-sm font-semibold">Sales and purchases</h2>
        <table className="w-full border-collapse">
          <thead>
            <tr>
              <th className={th}>Date</th>
              <th className={th}>Type</th>
              <th className={th}>Party</th>
              <th className={th}>Vehicle / driver</th>
              <th className={th}>Route</th>
              <th className={`${th} text-right`}>Amount</th>
            </tr>
          </thead>
          <tbody>
            {r.trips.length === 0 && (
              <tr>
                <td className={`${td} text-center text-neutral-500`} colSpan={6}>
                  No purchases or deliveries.
                </td>
              </tr>
            )}
            {r.trips.map((t) => (
              <tr key={`${t.kind}${t.id}`}>
                <td className={td}>{fmtDate(t.date)}</td>
                <td className={td}>{t.kind === "OUT" ? "Sale" : "Purchase"}</td>
                <td className={td}>{t.party}</td>
                <td className={td}>{[t.truckNo, t.driverName].filter(Boolean).join(" / ") || "-"}</td>
                <td className={td}>{t.from || t.to ? `${t.from ?? "?"} to ${t.to ?? "?"}` : "-"}</td>
                <td className={`${td} text-right tabular-nums`}>{money2(t.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <h2 className="mt-5 mb-1 text-sm font-semibold">Expenses</h2>
        <table className="w-full border-collapse">
          <tbody>
            {r.expenses.map((e) => (
              <tr key={e.name}>
                <td className={td}>{e.name}</td>
                <td className={`${td} text-right tabular-nums`}>{money2(e.value)}</td>
              </tr>
            ))}
            {r.staff.total > 0 && (
              <tr>
                <td className={td}>Staff salaries / wages</td>
                <td className={`${td} text-right tabular-nums`}>{money2(r.staff.total)}</td>
              </tr>
            )}
            {r.expenses.length === 0 && r.staff.total === 0 && (
              <tr>
                <td className={`${td} text-neutral-500`} colSpan={2}>
                  No expenses.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </PrintShell>
  );
}
