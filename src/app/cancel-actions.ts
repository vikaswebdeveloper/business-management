"use server";

import { requireOwner } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { InputError, run } from "@/lib/action-helpers";
import type { ActionState } from "@/lib/action-types";
import { assertNotFiled } from "@/lib/gst-filing";

/**
 * Cancels a sales invoice, as GST requires instead of deleting it: the invoice keeps its number (so the series has
 * no gap) and shows as cancelled, but no longer counts in sales, stock, the client's balance or GST returns,
 * except as a cancelled document in GSTR-1 table 13. It cannot be undone.
 */
export async function cancelInvoice(id: number, reason: string): Promise<ActionState> {
  const user = await requireOwner();
  const why = reason.trim();
  return run(async (tx) => {
    if (!Number.isInteger(id) || id <= 0) throw new InputError("Invoice not found");
    if (why.length < 3) throw new InputError("Write the reason for cancelling");
    if (why.length > 200) throw new InputError("Keep the reason under 200 characters");
    // a plain read hides cancelled invoices, so a second cancel finds nothing
    const inv = await tx.outgoing.findFirst({ where: { id }, select: { id: true, invoiceNo: true, challanNo: true, amount: true } });
    if (!inv) throw new InputError("This invoice was not found or is already cancelled");
    await assertNotFiled(tx, "outgoing", id, "cancel");
    await tx.outgoing.update({ where: { id }, data: { cancelled: true, cancelledAt: new Date(), cancelReason: why } });
    await audit(tx, {
      userId: user.id,
      action: "UPDATE",
      entity: "outgoing",
      entityId: id,
      summary: `Cancelled invoice ${inv.invoiceNo ?? inv.challanNo ?? `#${id}`}: ${why}`,
    });
  });
}
