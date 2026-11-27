"use client";

import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

export function PrintToolbar({ title }: { title: string }) {
  return (
    <div className="mx-auto mb-4 flex w-full max-w-[210mm] flex-wrap items-center justify-between gap-2 print:hidden">
      <h1 className="text-sm font-medium text-neutral-700 dark:text-neutral-200">{title}</h1>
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
  );
}
