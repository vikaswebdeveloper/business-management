import { Suspense } from "react";
import type { Metadata } from "next";
import { Loading } from "@/components/layout/loading";
import { OrdersView } from "../quotations/_parts/orders-view";

export const metadata: Metadata = { title: "Purchase orders" };

export default function Page({ searchParams }: PageProps<"/purchase-orders">) {
  return (
    <Suspense fallback={<Loading />}>
      <OrdersView kind="PO" searchParams={searchParams} />
    </Suspense>
  );
}
