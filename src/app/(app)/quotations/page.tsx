import { Suspense } from "react";
import type { Metadata } from "next";
import { Loading } from "@/components/layout/loading";
import { OrdersView } from "./_parts/orders-view";

export const metadata: Metadata = { title: "Quotations" };

export default function Page({ searchParams }: PageProps<"/quotations">) {
  return (
    <Suspense fallback={<Loading />}>
      <OrdersView kind="QUOTE" searchParams={searchParams} />
    </Suspense>
  );
}
