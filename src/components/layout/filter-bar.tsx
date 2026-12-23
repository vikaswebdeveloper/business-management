"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Filter, Loader2, Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { FancySelect, type FancyOption } from "@/components/forms/fancy-select";
import { ExcelLink } from "@/components/layout/export-actions";
import { cn } from "@/lib/utils";

export type FilterDef = {
  key: string;
  /** plural lowercase label, e.g. "clients" -> first option "All clients" */
  label: string;
  options: FancyOption[];
};

const RESET_KEYS = ["page", "edit", "editStaff"];

export function FilterBar({
  filters,
  searchPlaceholder = "Search…",
  excelKind,
  excelExtra,
  noSearch,
}: {
  filters: FilterDef[];
  searchPlaceholder?: string;
  excelKind?: string;
  excelExtra?: Record<string, string>;
  noSearch?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [pending, start] = useTransition();
  const urlQ = sp.get("q") ?? "";
  const [q, setQ] = useState(urlQ);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastUrlQ = useRef(urlQ);

  useEffect(() => {
    if (lastUrlQ.current !== urlQ) {
      lastUrlQ.current = urlQ;
      setQ(urlQ);
    }
  }, [urlQ]);

  function push(patch: Record<string, string | null>) {
    const p = new URLSearchParams(sp.toString());
    for (const k of RESET_KEYS) p.delete(k);
    for (const [k, v] of Object.entries(patch)) {
      if (v) p.set(k, v);
      else p.delete(k);
    }
    const qs = p.toString();
    start(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  }

  function onSearch(v: string) {
    setQ(v);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      lastUrlQ.current = v.trim();
      push({ q: v.trim() || null });
    }, 350);
  }

  const activeFilters = filters.filter((f) => sp.get(f.key));
  const count = activeFilters.length + (urlQ ? 1 : 0);

  function clear() {
    if (timer.current) clearTimeout(timer.current);
    setQ("");
    lastUrlQ.current = "";
    const patch: Record<string, string | null> = { q: null };
    for (const f of filters) patch[f.key] = null;
    push(patch);
  }

  // six or more filters only fit on one line on a laptop screen when each is a little narrower
  const dense = filters.length >= 6;
  return (
    <div className="mb-5 grid grid-cols-2 gap-2 rounded-2xl border bg-card p-2.5 shadow-xs lg:flex lg:flex-row lg:flex-wrap lg:items-center">
      {!noSearch && (
        <div className={cn("relative col-span-2 lg:max-w-xs lg:flex-1", dense ? "lg:min-w-40 2xl:min-w-48" : "lg:min-w-48")}>
          {pending ? (
            <Loader2 className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 animate-spin text-primary" />
          ) : (
            <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          )}
          <Input
            type="search"
            value={q}
            onChange={(e) => onSearch(e.target.value)}
            placeholder={searchPlaceholder}
            aria-label="Search"
            className="pl-8"
          />
        </div>
      )}
      {filters.length > 0 && (
        <span className="hidden items-center gap-1 text-xs text-muted-foreground 2xl:inline-flex">
          <Filter className="size-3.5" /> Filters
        </span>
      )}
      {filters.map((f) => {
        const active = !!sp.get(f.key);
        return (
          <FancySelect
            key={f.key}
            ariaLabel={f.label}
            className={dense ? "sm:w-36 lg:w-[7.25rem] 2xl:w-36" : "sm:w-36"}
            triggerClassName={cn(active && "border-primary/50 text-primary")}
            options={[{ value: "", label: `All ${f.label}` }, ...f.options]}
            value={sp.get(f.key) ?? ""}
            onValueChange={(v) => push({ [f.key]: v || null })}
          />
        );
      })}
      <div className="col-span-2 flex items-center gap-2 lg:ml-auto">
        {count > 0 && (
          <button
            type="button"
            onClick={clear}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border bg-card px-2.5 text-sm outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/60"
          >
            <X className="size-3.5" />
            Clear
            <span className="grid min-w-4 place-items-center rounded-full bg-brand px-1 text-[11px] font-semibold text-white">
              {count}
            </span>
          </button>
        )}
        {excelKind && <ExcelLink kind={excelKind} extra={excelExtra} />}
      </div>
    </div>
  );
}
