import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { BookText, Boxes, ChevronRight, Hourglass, Percent, ShoppingBag, ShoppingCart } from "lucide-react";
import { requireOwner } from "@/lib/auth";
import { fresh } from "@/lib/request";
import { REPORTS, type ReportKey } from "@/lib/reports";
import { PageHeader } from "@/components/layout/page";
import { Loading } from "@/components/layout/loading";

export const metadata: Metadata = { title: "Reports" };

const ICONS: Record<ReportKey, React.ReactNode> = {
  "day-book": <BookText />,
  "stock-summary": <Boxes />,
  outstanding: <Hourglass />,
  "sales-register": <ShoppingCart />,
  "purchase-register": <ShoppingBag />,
  "gst-rates": <Percent />,
};

export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  await fresh();
  await requireOwner();
  return (
    <>
      <PageHeader title="Reports" description="The reports accountants look for, built from the same entries as the P&L and the GST returns. Each one downloads to Excel." />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" data-reports>
        {REPORTS.map((r) => (
          <Link
            key={r.key}
            href={`/reports/${r.key}`}
            className="group flex items-start gap-3 rounded-2xl border bg-card p-4 shadow-xs transition-colors hover:border-primary/40 hover:bg-muted/40"
            data-report={r.key}
          >
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary [&_svg]:size-5">{ICONS[r.key]}</span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1 font-medium">
                {r.title}
                <ChevronRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
              </span>
              <span className="mt-1 block text-sm text-muted-foreground">{r.description}</span>
            </span>
          </Link>
        ))}
      </div>
    </>
  );
}
