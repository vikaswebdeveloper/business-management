"use client";

import Link from "next/link";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type PrintChoice = {
  label: string;
  href: string;
  active: boolean;
  title?: string;
};

function Choices({ label, items, attr }: { label: string; items: PrintChoice[]; attr: string }) {
  return (
    <div className="flex items-center gap-1 text-xs" role="group" aria-label={label} {...{ [attr]: "" }}>
      <span className="mr-1 text-neutral-600 dark:text-neutral-300">{label}</span>
      {items.map((c) => (
        <Link
          key={c.href}
          href={c.href}
          replace
          title={c.title}
          aria-current={c.active ? "true" : undefined}
          className={cn(
            "rounded-md border px-2 py-1 transition-colors",
            c.active ? "border-indigo-600 bg-indigo-600 text-white" : "border-neutral-300 bg-white text-neutral-800 hover:bg-neutral-100",
          )}
        >
          {c.label}
        </Link>
      ))}
    </div>
  );
}

export function PrintToolbar({
  title,
  papers,
  copies,
  width = "max-w-[210mm]",
}: {
  title: string;
  papers?: PrintChoice[];
  copies?: PrintChoice[];
  width?: string;
}) {
  return (
    <div className={cn("mx-auto mb-4 flex w-full flex-wrap items-center justify-between gap-2 print:hidden", width)} data-print-toolbar>
      <h1 className="text-sm font-medium text-neutral-700 dark:text-neutral-200">{title}</h1>
      <div className="flex flex-wrap items-center gap-3">
        {papers && <Choices label="Paper" items={papers} attr="data-paper-choices" />}
        {copies && <Choices label="Copies" items={copies} attr="data-copy-choices" />}
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => window.close()}>
            Close
          </Button>
          <Button onClick={() => window.print()}>
            <Printer className="size-4" />
            Print / Save as PDF
          </Button>
        </div>
      </div>
    </div>
  );
}
