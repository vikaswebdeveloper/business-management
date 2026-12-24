import { PrintToolbar, type PrintChoice } from "@/components/print/print-toolbar";
import { COPY_LABELS, PAGE_CSS, PAPERS, type Paper } from "@/lib/print-options";

/**
 * The page around a printed document: the toolbar (hidden when printing) and the @page size.
 * choices: show the paper size picker (and the copies picker when copies is set) as links to the same page.
 */
export function PrintShell({
  toolbarTitle,
  children,
  paper = "a4",
  choices,
}: {
  toolbarTitle: string;
  children: React.ReactNode;
  paper?: Paper;
  choices?: { path: string; paper: Paper; copies?: 1 | 2 | 3 | null };
}) {
  const href = (p: Paper, c: number | null | undefined) => {
    const q = new URLSearchParams();
    if (p !== "a4") q.set("paper", p);
    if (c && c > 1) q.set("copies", String(c));
    const s = q.toString();
    return s ? `${choices!.path}?${s}` : choices!.path;
  };
  const paperChoices: PrintChoice[] | undefined = choices
    ? PAPERS.map((p) => ({
        label: p.label,
        href: href(p.value, choices.copies),
        active: p.value === choices.paper,
      }))
    : undefined;
  const copyChoices: PrintChoice[] | undefined =
    choices && choices.copies
      ? [1, 2, 3].map((c) => ({
          label: c === 1 ? "1 copy" : `${c} copies`,
          title: COPY_LABELS.slice(0, c).join(", "),
          href: href(choices.paper, c),
          active: c === choices.copies,
        }))
      : undefined;
  const width = paper === "thermal" ? "max-w-[80mm]" : paper === "a5" ? "max-w-[148mm]" : "max-w-[210mm]";
  return (
    <div className="min-h-svh w-full bg-neutral-200/70 p-4 [color-scheme:light] sm:p-6 dark:bg-neutral-900 print:bg-white print:p-0" data-paper={paper}>
      <style>{`@page { ${PAGE_CSS[paper]} } @media print { html, body { background: #fff !important; color: #171717 !important; color-scheme: light; } * { print-color-adjust: exact; -webkit-print-color-adjust: exact; } tr { break-inside: avoid; } [data-copy-page] + [data-copy-page] { break-before: page; } }`}</style>
      <PrintToolbar title={toolbarTitle} papers={paperChoices} copies={copyChoices} />
      <div className={`mx-auto w-full ${width}`}>{children}</div>
    </div>
  );
}
