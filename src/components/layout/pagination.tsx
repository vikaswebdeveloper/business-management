import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { buildHref } from "@/lib/url";
import type { PageInfo, SP } from "@/lib/paginate";
import { cn } from "@/lib/utils";

function pageList(page: number, pages: number): (number | "gap")[] {
  const set = new Set<number>([1, pages, page - 1, page, page + 1]);
  const nums = [...set].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);
  const out: (number | "gap")[] = [];
  nums.forEach((n, i) => {
    if (i > 0 && n - nums[i - 1] > 1) out.push("gap");
    out.push(n);
  });
  return out;
}

export function Pagination({
  info,
  path,
  sp,
  pageKey = "page",
}: {
  info: PageInfo;
  path: string;
  sp: SP;
  pageKey?: string;
}) {
  if (info.total === 0) return null;
  const href = (p: number) => buildHref(path, sp, { [pageKey]: p === 1 ? null : p }, ["edit"]);
  const btn =
    "inline-flex h-8 min-w-8 items-center justify-center rounded-lg border px-2.5 text-sm tabular-nums outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/60";
  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm">
      <p className="text-muted-foreground" data-pagination-summary>
        Showing{" "}
        <b className="font-semibold text-foreground tabular-nums">
          {info.first}-{info.last}
        </b>{" "}
        of <b className="font-semibold text-foreground tabular-nums">{info.total}</b>
      </p>
      {info.pages > 1 && (
        <nav className="flex items-center gap-1" aria-label="Pagination">
          {info.page > 1 ? (
            <Link href={href(info.page - 1)} scroll={false} className={btn} aria-label="Previous page">
              <ChevronLeft className="size-4" />
              <span className="ml-1 hidden sm:inline">Prev</span>
            </Link>
          ) : (
            <span className={cn(btn, "pointer-events-none opacity-40")} aria-disabled>
              <ChevronLeft className="size-4" />
              <span className="ml-1 hidden sm:inline">Prev</span>
            </span>
          )}
          {pageList(info.page, info.pages).map((p, i) =>
            p === "gap" ? (
              <span key={`g${i}`} className="px-1 text-muted-foreground">
                …
              </span>
            ) : p === info.page ? (
              <span key={p} aria-current="page" className={cn(btn, "border-transparent bg-brand text-white")}>
                {p}
              </span>
            ) : (
              <Link key={p} href={href(p)} scroll={false} className={btn}>
                {p}
              </Link>
            ),
          )}
          {info.page < info.pages ? (
            <Link href={href(info.page + 1)} scroll={false} className={btn} aria-label="Next page">
              <span className="mr-1 hidden sm:inline">Next</span>
              <ChevronRight className="size-4" />
            </Link>
          ) : (
            <span className={cn(btn, "pointer-events-none opacity-40")} aria-disabled>
              <span className="mr-1 hidden sm:inline">Next</span>
              <ChevronRight className="size-4" />
            </span>
          )}
        </nav>
      )}
    </div>
  );
}
