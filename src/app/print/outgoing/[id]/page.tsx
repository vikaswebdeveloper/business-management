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

export const metadata: Metadata = { title: "Delivery challan" };

export default function Page({ params }: PageProps<"/print/outgoing/[id]">) {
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
    db.outgoing.findUnique({ where: { id: n }, include: { party: true, type: true, lines: { include: { item: true } } } }),
    getBusiness(),
  ]);
  if (!doc) notFound();
  const total = num(doc.amount);
  return (
    <PrintShell toolbarTitle="Invoice / challan - print or save as PDF">
      <DocumentSheet
        business={business}
        title="Invoice / delivery challan"
        meta={[
          ["Challan no.", doc.challanNo ?? `#${doc.id}`],
          ["Date", fmtDate(doc.date)],
          ["Type", doc.type?.name ?? "-"],
          ["Status", doc.status === "PENDING" ? "Pending" : "Delivered"],
          ["Vehicle", doc.truckNo ?? "-"],
          ["Driver", doc.driverName ?? "-"],
          ["Route", doc.fromPlace || doc.toPlace ? `${doc.fromPlace ?? "?"} to ${doc.toPlace ?? "?"}` : "-"],
        ]}
        partyLabel="Bill to / deliver to"
        party={doc.party}
        lines={doc.lines.map((l) => ({ name: l.item.name, unit: l.item.unit, quantity: l.quantity, rate: l.rate, amount: l.amount }))}
        subtotal={total}
        total={total}
        note={doc.note}
        footer={business.invoiceFooter}
        leftSign="Receiver's signature"
        rightSign={`For ${business.businessName}`}
      />
    </PrintShell>
  );
}
