import { Suspense } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { fresh } from "@/lib/request";
import { getBusiness, num } from "@/lib/queries";
import { fmtDate } from "@/lib/dates";
import { PrintShell } from "@/components/print/print-shell";
import { DocumentSheet } from "@/components/print/document-sheet";

export const metadata: Metadata = { title: "Purchase entry" };

export default function Page({ params }: PageProps<"/print/incoming/[id]">) {
  return (
    <Suspense fallback={<div className="p-6 text-sm">Loading…</div>}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: { params: Promise<{ id: string }> }) {
  await fresh();
  const { id } = await params;
  await requireUser();
  const n = Number.parseInt(id, 10);
  if (!Number.isFinite(n)) notFound();
  const [doc, business] = await Promise.all([
    db.incoming.findUnique({ where: { id: n }, include: { party: true, type: true, lines: { include: { item: true } } } }),
    getBusiness(),
  ]);
  if (!doc) notFound();
  const subtotal = num(doc.amount);
  const freight = num(doc.freight);
  return (
    <PrintShell toolbarTitle="Purchase entry - print or save as PDF">
      <DocumentSheet
        business={business}
        title="Purchase entry"
        meta={[
          ["Bill no.", doc.billNo ?? `#${doc.id}`],
          ["Date", fmtDate(doc.date)],
          ["Type", doc.type?.name ?? "-"],
          ["Vehicle", doc.truckNo ?? "-"],
          ["Driver", doc.driverName ?? "-"],
          ["Route", doc.fromPlace || doc.toPlace ? `${doc.fromPlace ?? "?"} to ${doc.toPlace ?? "?"}` : "-"],
        ]}
        partyLabel="Supplier"
        party={doc.party}
        lines={doc.lines.map((l) => ({ name: l.item.name, unit: l.item.unit, quantity: l.quantity, rate: l.rate, amount: l.amount }))}
        subtotal={subtotal}
        freight={freight}
        total={subtotal + freight}
        note={doc.note}
        leftSign="Received by"
        rightSign={`For ${business.businessName}`}
      />
    </PrintShell>
  );
}
