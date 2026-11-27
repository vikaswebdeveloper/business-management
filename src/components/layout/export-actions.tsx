"use client";

import { useSearchParams } from "next/navigation";
import { FileSpreadsheet, Printer } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Excel download that follows the page's current filters */
export function ExcelLink({ kind, extra }: { kind: string; extra?: Record<string, string> }) {
  const sp = useSearchParams();
  const p = new URLSearchParams(sp.toString());
  p.delete("page");
  p.delete("edit");
  p.delete("editStaff");
  p.delete("tab");
  for (const [k, v] of Object.entries(extra ?? {})) p.set(k, v);
  const qs = p.toString();
  return (
    <a
      href={`/export/${kind}${qs ? `?${qs}` : ""}`}
      download
      aria-label="Excel"
      title="Download Excel"
      data-excel
      className={cn(buttonVariants({ variant: "outline" }), "shrink-0")}
    >
      <FileSpreadsheet className="size-4 text-emerald-600" />
      <span className="lg:max-2xl:hidden">Excel</span>
    </a>
  );
}

export function PrintButton({ href, label = "Print / PDF" }: { href: string; label?: string }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className={cn(buttonVariants({ variant: "outline" }), "shrink-0")}>
      <Printer className="size-4 text-primary" />
      {label}
    </a>
  );
}
