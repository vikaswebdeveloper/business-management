"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Download, FileSpreadsheet, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { previewImport, runImport, type ImportCounts, type ImportPreviewRow } from "@/app/import-actions";
import type { ImportKind } from "@/lib/import-excel";
import { cn } from "@/lib/utils";

/** Rows listed in the preview table; the counts above it always cover the whole file. */
const SHOWN = 300;

type Status = "error" | "add" | "update" | "skip";

function statusOf(r: ImportPreviewRow, update: boolean): Status {
  if (r.error) return "error";
  if (!r.exists) return "add";
  return update ? "update" : "skip";
}

const STATUS_TEXT: Record<Exclude<Status, "error">, string> = { add: "Will be added", update: "Will be updated", skip: "Already there, skipped" };

/**
 * Upload an Excel or CSV file of items, or of clients and suppliers: every row is checked and shown before anything is
 * saved, then the valid rows are imported in one go (src/app/import-actions.ts).
 */
export function ImportPanel({ kind }: { kind: ImportKind }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [rows, setRows] = useState<ImportPreviewRow[] | null>(null);
  const [ignored, setIgnored] = useState<string[]>([]);
  const [update, setUpdate] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<ImportCounts | null>(null);
  const [pending, start] = useTransition();
  const what = kind === "items" ? "items" : "clients and suppliers";
  const id = `import-file-${kind}`;

  function formData(f: File) {
    const fd = new FormData();
    fd.set("kind", kind);
    fd.set("file", f);
    if (update) fd.set("updateExisting", "on");
    return fd;
  }

  function pick(f: File | null) {
    setFile(f);
    setRows(null);
    setIgnored([]);
    setError(null);
    setDone(null);
    if (!f) return;
    start(async () => {
      const res = await previewImport(formData(f));
      if (!res.ok) setError(res.error ?? "Could not read the file");
      else {
        setRows(res.rows ?? []);
        setIgnored(res.ignored ?? []);
      }
    });
  }

  function importNow() {
    if (!file) return;
    setError(null);
    start(async () => {
      const res = await runImport(formData(file));
      if (!res.ok) {
        setError(res.error ?? "Could not import");
        return;
      }
      setDone(res.counts ?? null);
      setRows(null);
      setFile(null);
      if (input.current) input.current.value = "";
      router.refresh();
    });
  }

  const counts = rows ? rows.reduce((c, r) => ({ ...c, [statusOf(r, update)]: c[statusOf(r, update)] + 1 }), { error: 0, add: 0, update: 0, skip: 0 } as Record<Status, number>) : null;
  const toImport = counts ? counts.add + counts.update : 0;
  // rows with a problem first, so they are easy to find
  const listed = rows ? [...rows].sort((a, b) => Number(!a.error) - Number(!b.error) || a.line - b.line).slice(0, SHOWN) : [];

  return (
    <div data-import-panel={kind} className="grid gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <a
          href={`/export/template/${kind}`}
          download
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border bg-card px-3 text-sm font-medium hover:bg-muted"
          data-import-template
        >
          <Download className="size-4" /> Download the template
        </a>
        <label
          htmlFor={id}
          className={cn(
            "inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground hover:bg-primary/90",
            pending && "pointer-events-none opacity-60",
          )}
        >
          <Upload className="size-4" /> {file ? "Choose another file" : "Choose Excel or CSV file"}
        </label>
        <input
          ref={input}
          id={id}
          type="file"
          aria-label={`Excel or CSV file of ${what}`}
          accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
          className="sr-only"
          onChange={(e) => pick(e.target.files?.[0] ?? null)}
        />
        {file && (
          <span className="inline-flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground">
            <FileSpreadsheet className="size-4 shrink-0" />
            <span className="truncate">{file.name}</span>
          </span>
        )}
        {pending && <span className="text-sm text-muted-foreground">Working…</span>}
      </div>
      <p className="text-xs text-muted-foreground">
        Fill in the template (or use your own sheet with the same headings), then upload it. Every row is checked first; nothing is saved until you press Import. Up to 5000 rows per file.
      </p>

      {error && (
        <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/5 px-3 py-2 text-sm text-red-700 dark:text-red-400">
          {error}
        </p>
      )}

      {done && (
        <p role="status" data-import-result className="flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/5 px-3 py-2 text-sm text-emerald-700 dark:text-emerald-400">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
          <span>
            Imported: {done.added} added, {done.updated} updated, {done.skipped} already there, {done.failed} rows with errors not imported.
          </span>
        </p>
      )}

      {rows && counts && (
        <div className="grid gap-3" data-import-preview>
          <p className="text-sm" data-import-summary>
            <strong>{rows.length}</strong> rows read: <span className="text-emerald-700 dark:text-emerald-400">{counts.add} new</span>,{" "}
            <span>{counts.update + counts.skip} already in your list</span>,{" "}
            <span className={cn(counts.error > 0 && "font-medium text-red-700 dark:text-red-400")}>{counts.error} with errors</span>.
          </p>
          {ignored.length > 0 && <p className="text-xs text-muted-foreground">Columns not used: {ignored.slice(0, 12).join(", ")}</p>}
          {counts.update + counts.skip > 0 && (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={update} onChange={(e) => setUpdate(e.target.checked)} className="size-4 accent-[var(--primary)]" />
              Update {kind === "items" ? "items" : "clients and suppliers"} that are already in the list with the details in the file
            </label>
          )}
          <div className="max-h-96 overflow-auto rounded-lg border">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-muted/80 text-left text-xs text-muted-foreground backdrop-blur">
                <tr>
                  <th className="px-3 py-2 font-medium">Row</th>
                  <th className="px-3 py-2 font-medium">Name</th>
                  {kind === "parties" && <th className="px-3 py-2 font-medium">Type</th>}
                  <th className="px-3 py-2 font-medium">Result</th>
                </tr>
              </thead>
              <tbody>
                {listed.map((r) => {
                  const s = statusOf(r, update);
                  return (
                    <tr key={r.line} data-import-row data-status={s} className="border-t">
                      <td className="px-3 py-1.5 tabular-nums text-muted-foreground">{r.line}</td>
                      <td className="max-w-64 truncate px-3 py-1.5">{r.name || <span className="text-muted-foreground">(no name)</span>}</td>
                      {kind === "parties" && <td className="px-3 py-1.5">{r.label}</td>}
                      <td className={cn("px-3 py-1.5", s === "error" ? "text-red-700 dark:text-red-400" : s === "skip" ? "text-muted-foreground" : "text-emerald-700 dark:text-emerald-400")}>
                        {r.error ?? STATUS_TEXT[s as Exclude<Status, "error">]}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {rows.length > SHOWN && <p className="text-xs text-muted-foreground">Showing {SHOWN} of {rows.length} rows; rows with errors are listed first.</p>}
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" onClick={importNow} disabled={pending || toImport === 0} data-import-run>
              {toImport === 0 ? "Nothing to import" : `Import ${toImport} ${toImport === 1 ? "row" : "rows"}`}
            </Button>
            {counts.error > 0 && toImport > 0 && <span className="text-xs text-muted-foreground">Rows with errors are left out. Fix them in the file and import it again later.</span>}
          </div>
        </div>
      )}
    </div>
  );
}
