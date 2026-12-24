import { Suspense } from "react";
import type { Metadata } from "next";
import { OrderPrint } from "../../quotation/_parts/order-print";

export const metadata: Metadata = { title: "Purchase order" };

export default function Page({ params }: PageProps<"/print/purchase-order/[id]">) {
  return (
    <Suspense fallback={<div className="p-6 text-sm">Loading…</div>}>
      <OrderPrint kind="PO" params={params} />
    </Suspense>
  );
}
