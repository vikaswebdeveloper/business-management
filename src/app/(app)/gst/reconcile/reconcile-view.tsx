"use client";

import { useMemo, useState } from "react";
import { FileUp } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { parse2b, reconcile, type BookInvoice, type RecoRow, type TwoBInvoice } from "@/lib/gst-math";
import { parse2a } from "@/lib/gst-2a";
import { money2 } from "@/lib/money";
import { cn } from "@/lib/utils";

const MAX_BYTES = 10 * 1024 * 1024;

const STATUS: Record<RecoRow["status"], { label: string; cls: string }> = {
  MATCHED: { label: "Matched", cls: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400" },
  MISMATCH: { label: "Mismatch", cls: "bg-amber-500/15 text-amber-700 dark:text-amber-400" },
  ONLY_2B: { label: "Only in 2B", cls: "bg-sky-500/15 text-sky-700 dark:text-sky-400" },
  ONLY_BOOKS: { label: "Only in books", cls: "bg-red-500/15 text-red-700 dark:text-red-400" },
};

const d = (x: Date | null | undefined) => (x ? new Date(x).toISOString().slice(0, 10).split("-").reverse().join("-") : "");
const tax = (x?: { iamt: number; camt: number; samt: number; csamt: number }) => (x ? x.iamt + x.camt + x.samt + x.csamt : 0);

/** Reads the GSTR-2B file in the browser (it is never uploaded or stored) and matches it with the purchases. */
export function ReconcileView({ books, kind = "2B" }: { books: (Omit<BookInvoice, "date"> & { date: string })[]; kind?: "2B" | "2A" }) {
  const [twoB, setTwoB] = useState<{ invoices: TwoBInvoice[]; gstin: string; period: string } | null>(null);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<RecoRow["status"] | "ALL">("ALL");

  const bookRows = useMemo(() => books.map((b) => ({ ...b, date: new Date(b.date) })), [books]);
  const rows = useMemo(() => (twoB ? reconcile(bookRows, twoB.invoices) : []), [twoB, bookRows]);
  const counts = useMemo(() => {
    const c = { MATCHED: 0, MISMATCH: 0, ONLY_2B: 0, ONLY_BOOKS: 0 };
    for (const r of rows) c[r.status]++;
    return c;
  }, [rows]);

  async function onFile(f: File | undefined) {
    setError("");
    if (!f) return;
    if (f.size > MAX_BYTES) return setError("The file is larger than 10 MB. Download the 2B for one month at a time.");
    try {
      const parsed = (kind === "2A" ? parse2a : parse2b)(JSON.parse(await f.text()));
      if (!parsed.invoices.length) return setError(`No B2B invoices were found in this file. Choose the GSTR-${kind} JSON downloaded from the GST portal.`);
      setTwoB(parsed);
    } catch {
      setError(`This file could not be read. Choose the GSTR-${kind} JSON file downloaded from the GST portal.`);
    }
  }

  const shown = filter === "ALL" ? rows : rows.filter((r) => r.status === filter);

  return (
    <div className="grid gap-4" data-reconcile>
      <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed bg-muted/30 p-6 text-center hover:bg-muted/60">
        <FileUp className="size-6 text-primary" />
        <span className="text-sm font-medium">Choose the GSTR-{kind} JSON file</span>
        <span className="text-xs text-muted-foreground">GST portal: Returns, GSTR-{kind}, Download JSON. The file stays on this device.</span>
        <input type="file" accept=".json,application/json" className="sr-only" data-2b-file onChange={(e) => onFile(e.target.files?.[0])} />
      </label>
      {error && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
      {twoB && (
        <>
          <p className="text-sm text-muted-foreground">
            GSTR-{kind} {twoB.period ? `for ${twoB.period.slice(0, 2)}/${twoB.period.slice(2)}` : ""} {twoB.gstin ? `of ${twoB.gstin}` : ""}: {twoB.invoices.length} invoices. Books: {books.length} purchases from registered suppliers.
          </p>
          <div className="flex flex-wrap gap-2" data-reco-counts>
            {(["ALL", "MISMATCH", "ONLY_2B", "ONLY_BOOKS", "MATCHED"] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setFilter(k)}
                className={cn("rounded-full border px-3 py-1 text-sm", filter === k ? "border-primary bg-primary/10 font-medium text-primary" : "text-muted-foreground")}
              >
                {k === "ALL" ? `All (${rows.length})` : `${STATUS[k].label} (${counts[k]})`}
              </button>
            ))}
          </div>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Status</TableHead>
                  <TableHead>Supplier</TableHead>
                  <TableHead>GSTIN</TableHead>
                  <TableHead>Invoice</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead className="text-right">Taxable (books)</TableHead>
                  <TableHead className="text-right">Taxable (2B)</TableHead>
                  <TableHead className="text-right">Tax (books)</TableHead>
                  <TableHead className="text-right">Tax (2B)</TableHead>
                  <TableHead>Note</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {shown.map((r, i) => (
                  <TableRow key={`${r.ctin}-${r.inum}-${i}`} data-reco-row={r.status}>
                    <TableCell>
                      <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap", STATUS[r.status].cls)}>{STATUS[r.status].label}</span>
                    </TableCell>
                    <TableCell>{r.supplier}</TableCell>
                    <TableCell className="font-mono text-xs">{r.ctin}</TableCell>
                    <TableCell>{r.inum}</TableCell>
                    <TableCell className="whitespace-nowrap">{d(r.date)}</TableCell>
                    <TableCell className="text-right tabular-nums">{r.books ? money2(r.books.txval) : "-"}</TableCell>
                    <TableCell className="text-right tabular-nums">{r.twoB ? money2(r.twoB.txval) : "-"}</TableCell>
                    <TableCell className="text-right tabular-nums">{r.books ? money2(tax(r.books)) : "-"}</TableCell>
                    <TableCell className="text-right tabular-nums">{r.twoB ? money2(tax(r.twoB)) : "-"}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {r.status === "ONLY_2B"
                        ? "Not entered in your purchases"
                        : r.status === "ONLY_BOOKS"
                          ? "Supplier has not filed it yet: ITC may not be available"
                          : r.diff && (r.diff.txval || r.diff.tax)
                            ? `Difference: taxable ${money2(r.diff.txval)}, tax ${money2(r.diff.tax)}`
                            : r.note}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </>
      )}
    </div>
  );
}
