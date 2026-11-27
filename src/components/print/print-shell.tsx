import { PrintToolbar } from "@/components/print/print-toolbar";

export function PrintShell({ toolbarTitle, children }: { toolbarTitle: string; children: React.ReactNode }) {
  return (
    <div className="min-h-svh w-full bg-neutral-200/70 p-4 sm:p-6 dark:bg-neutral-900 print:bg-white print:p-0">
      <style>{`@page { size: A4; margin: 12mm } @media print { html, body { background: #fff !important; } * { print-color-adjust: exact; -webkit-print-color-adjust: exact; } tr { break-inside: avoid; } }`}</style>
      <PrintToolbar title={toolbarTitle} />
      {children}
    </div>
  );
}
