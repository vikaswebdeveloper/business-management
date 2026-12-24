import { Suspense } from "react";
import type { Metadata } from "next";
import { OrderPrint } from "../_parts/order-print";

export const metadata: Metadata = { title: "Quotation" };

export default function Page({ params }: PageProps<"/print/quotation/[id]">) {
  return (
    <Suspense fallback={<div className="p-6 text-sm">Loading…</div>}>
      <OrderPrint kind="QUOTE" params={params} />
    </Suspense>
  );
}
