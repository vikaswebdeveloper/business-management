"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowRightLeft, Check, RotateCcw, Trash2, X, Ban } from "lucide-react";
import { convertOrder, deleteOrder, setOrderStatus } from "@/app/order-actions";
import type { ActionState } from "@/lib/action-types";
import { canConvert, canSetStatus, type OrderStatus } from "@/lib/orders";
import { rowAction, rowActionDelete } from "@/components/forms/row-action-style";

function useRun() {
  const [pending, start] = useTransition();
  const go = (confirm: string | null, fn: () => Promise<ActionState>, after?: (r: ActionState) => void) => {
    if (confirm && !window.confirm(confirm)) return;
    start(async () => {
      const res = await fn();
      if (!res.ok) window.alert(res.error ?? "Could not save");
      else after?.(res);
    });
  };
  return { pending, go };
}

/**
 * Buttons on an order card. owner: may change the status and delete; canConvertIt: may turn it into a sale or purchase
 * (staff may convert quotations, only owners convert purchase orders). After converting, owners land on the new entry's
 * edit form to add the vehicle, challan or bill details.
 */
export function OrderButtons({
  id,
  status,
  kind,
  owner,
  canConvertIt,
}: {
  id: number;
  status: string;
  kind: "QUOTE" | "PO";
  owner: boolean;
  canConvertIt: boolean;
}) {
  const router = useRouter();
  const { pending, go } = useRun();
  const set = (to: OrderStatus, confirm: string | null = null) => go(confirm, () => setOrderStatus(id, to));
  const target = kind === "QUOTE" ? "sale" : "purchase";
  const entryPath = kind === "QUOTE" ? "/outgoing" : "/incoming";
  return (
    <>
      {canConvertIt && canConvert(status) && (
        <button
          type="button"
          disabled={pending}
          data-convert-order
          aria-label={`Make ${target}`}
          title={`Turn into a ${target} dated today`}
          className={`${rowAction} w-auto! gap-1 px-2 text-xs`}
          onClick={() =>
            go(`Turn this into a ${target} dated today? Stock and the ${kind === "QUOTE" ? "client's" : "supplier's"} balance change at once.`, () => convertOrder(id), (r) => {
              router.push(owner && r.id ? `${entryPath}?edit=${r.id}` : entryPath);
            })
          }
        >
          <ArrowRightLeft /> Make {target}
        </button>
      )}
      {owner && canSetStatus(status, "ACCEPTED") && (
        <button type="button" disabled={pending} aria-label="Mark accepted" title="Mark accepted" className={rowAction} onClick={() => set("ACCEPTED")} data-order-accept>
          <Check />
        </button>
      )}
      {owner && canSetStatus(status, "REJECTED") && (
        <button type="button" disabled={pending} aria-label="Mark rejected" title="Mark rejected" className={rowAction} onClick={() => set("REJECTED")} data-order-reject>
          <X />
        </button>
      )}
      {owner && canSetStatus(status, "CANCELLED") && (
        <button type="button" disabled={pending} aria-label="Cancel" title="Cancel" className={rowAction} onClick={() => set("CANCELLED", "Cancel this order?")} data-order-cancel>
          <Ban />
        </button>
      )}
      {owner && (status === "REJECTED" || status === "CANCELLED") && (
        <button type="button" disabled={pending} aria-label="Reopen" title="Reopen" className={rowAction} onClick={() => set("OPEN")}>
          <RotateCcw />
        </button>
      )}
      {owner && status !== "CONVERTED" && (
        <button
          type="button"
          disabled={pending}
          aria-label="Delete"
          title="Delete"
          className={rowActionDelete}
          onClick={() => go("Delete this order? This cannot be undone.", () => deleteOrder(id))}
        >
          <Trash2 />
        </button>
      )}
    </>
  );
}
