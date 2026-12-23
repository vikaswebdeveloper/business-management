import "server-only";
import { connection } from "next/server";
import { Segmented } from "@/components/layout/segmented";
import { requireOwner } from "@/lib/auth";
import { todayDate, toISODate } from "@/lib/dates";
import { money2 } from "@/lib/money";
import { fyOptions, periodFromSearch, periodOptions, type GstPeriod, type Tax } from "@/lib/gst-math";
import { gstContext } from "@/lib/gst-reports";
import { stateName } from "@/lib/gst";
import { TableCell } from "@/components/ui/table";
import { PeriodPicker } from "./period-picker";
import { cn } from "@/lib/utils";

export type SP = Record<string, string | string[] | undefined>;

export const one = (sp: SP, k: string) => {
  const v = sp[k];
  return Array.isArray(v) ? v[0] : v;
};

/** Owner only. The period of the return and the business's GST details. */
export async function gstPage(searchParams: Promise<SP>) {
  await connection();
  const sp = await searchParams;
  await requireOwner();
  const today = todayDate();
  const period = periodFromSearch(sp, today);
  const ctx = await gstContext();
  return { sp, today, period, ctx, composition: ctx.scheme === "COMPOSITION" };
}

export function Period({ period, today }: { period: GstPeriod; today: Date }) {
  return <PeriodPicker fy={period.fy} period={period.key} years={fyOptions(today)} periods={periodOptions()} />;
}

/** The address of a GST page for this period, e.g. /gst/gstr1?fy=2026-27&p=11 */
export const periodQs = (p: GstPeriod, extra: Record<string, string> = {}) => new URLSearchParams({ fy: p.fy, p: p.key, ...extra }).toString();

export function GstTabs({ active, period, composition }: { active: string; period: GstPeriod; composition: boolean }) {
  const qs = periodQs(period);
  const tabs = composition
    ? [
        { href: "/gst", label: "Overview" },
        { href: "/gst/cmp08", label: "CMP-08" },
        { href: "/gst/gstr4", label: "GSTR-4 (annual)" },
        { href: "/gst/ledger", label: "Tax registers" },
      ]
    : [
        { href: "/gst", label: "Overview" },
        { href: "/gst/gstr1", label: "GSTR-1" },
        { href: "/gst/gstr3b", label: "GSTR-3B" },
        { href: "/gst/reconcile", label: "Match GSTR-2B" },
        { href: "/gst/ledger", label: "Tax registers" },
      ];
  return (
    <nav aria-label="GST returns" data-gst-tabs className="mb-4 overflow-x-auto">
      <Segmented items={tabs.map((t) => ({ href: `${t.href}?${qs}`, label: t.label, active: t.href === active }))} />
    </nav>
  );
}

/** Download links for a report: Excel and the portal JSON. */
export function Downloads({ report, period, json = true, extra = {} }: { report: string; period: GstPeriod; json?: boolean; extra?: Record<string, string> }) {
  const qs = periodQs(period, extra);
  const cls = "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border bg-card px-3 text-sm font-medium shadow-xs hover:bg-muted";
  return (
    <div className="flex flex-wrap gap-2">
      <a className={cls} href={`/export/gst/${report}?${qs}`} download data-gst-excel>
        Excel
      </a>
      {json && (
        <a className={cls} href={`/export/gst/${report}?${qs}&format=json`} download data-gst-json>
          JSON for the GST portal
        </a>
      )}
    </div>
  );
}

export const m2 = (v: number) => money2(v);
export const pos = (code: string) => (code ? `${code} - ${stateName(code)}` : "");
export const dateText = (d: Date | null) => (d ? toISODate(d).split("-").reverse().join("-") : "");

/** Right-aligned money cells for taxable value and each tax. */
export function TaxCells({ t, cess = true }: { t: Tax; cess?: boolean }) {
  return (
    <>
      <Num v={t.txval} />
      <Num v={t.iamt} />
      <Num v={t.camt} />
      <Num v={t.samt} />
      {cess && <Num v={t.csamt} />}
    </>
  );
}

export function Num({ v, className }: { v: number; className?: string }) {
  return <TableCell className={cn("text-right tabular-nums", v < 0 && "text-red-600 dark:text-red-400", className)}>{v ? m2(v) : "-"}</TableCell>;
}

export const TAX_HEADS = ["Taxable value", "IGST", "CGST", "SGST", "Cess"];

/** The composition rate from the page address: 1, 2, 5 or 6 percent. */
export const compositionRate = (sp: SP) => (["1", "2", "5", "6"].includes(one(sp, "rate") ?? "") ? one(sp, "rate")! : "1");
