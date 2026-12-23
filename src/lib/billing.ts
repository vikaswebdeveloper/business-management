import "server-only";
import { rawDb } from "@/lib/db-raw";
import { audit } from "@/lib/audit";
import { nextPeriod, planByCode } from "@/lib/plans";

export type SettleResult = "settled" | "already" | "unknown" | "mismatch";

/**
 * Marks an order paid and gives the customer the plan. Safe to call more than once for the same order (browser return
 * and webhook both call it): only the first call changes anything. `paidPaise`, when known, must equal what we asked for.
 */
export async function settleOrder(razorpayOrderId: string, paymentId: string, paidPaise: number | null): Promise<SettleResult> {
  const order = await rawDb.planOrder.findUnique({ where: { razorpayOrderId } });
  const plan = order && planByCode(order.planCode);
  if (!order || !plan) return "unknown";
  if (paidPaise !== null && paidPaise !== order.amountPaise) {
    console.error("Payment amount does not match the order", razorpayOrderId);
    return "mismatch";
  }
  if (order.status === "PAID") return "already";

  return rawDb.$transaction(async (tx) => {
    const org = await tx.organization.findUnique({ where: { id: order.orgId } });
    if (!org) return "unknown" as const;
    const { start, end } = nextPeriod(org.paidUntil, plan);
    // only one caller can flip CREATED to PAID
    const flip = await tx.planOrder.updateMany({
      where: { id: order.id, status: "CREATED" },
      data: { status: "PAID", razorpayPaymentId: paymentId.slice(0, 64), paidAt: new Date(), periodStart: start, periodEnd: end },
    });
    if (flip.count !== 1) return "already" as const;
    await tx.organization.update({ where: { id: org.id }, data: { planCode: plan.code, businessLimit: plan.businesses, paidUntil: end } });
    await audit(tx, { userId: null, action: "UPDATE", entity: "organization", entityId: org.id, summary: `Plan ${plan.name} paid (${razorpayOrderId})` });
    return "settled" as const;
  });
}
