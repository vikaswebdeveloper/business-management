"use server";

import { DEMO_BLOCKED, isDemoLogin } from "@/lib/demo";
import { revalidatePath } from "next/cache";
import { rawDb } from "@/lib/db-raw";
import { requireAdmin } from "@/lib/auth";
import { settleOrder } from "@/lib/billing";
import { mayBuy, planByCode } from "@/lib/plans";
import { createRazorpayOrder, razorpayConfig } from "@/lib/razorpay";
import { verifyPaymentSignature } from "@/lib/razorpay-crypto";
import { hit } from "@/lib/throttle";

export type CheckoutInfo =
  | { ok: true; keyId: string; orderId: string; amountPaise: number; planName: string; name: string; email: string }
  | { ok: false; error: string };

/** Step 1 of paying: the server decides the price from the plan code and opens an order with Razorpay. */
export async function startCheckout(planCode: string): Promise<CheckoutInfo> {
  const admin = await requireAdmin();
  if (isDemoLogin(admin.username)) return { ok: false, error: DEMO_BLOCKED };
  const plan = planByCode(planCode);
  if (!plan) return { ok: false, error: "Choose a plan" };
  const cfg = razorpayConfig();
  if (!cfg) return { ok: false, error: "Online payment is not available right now. Please contact support." };
  if (!(await hit(`order:${admin.orgId}`, 20))) return { ok: false, error: "Too many attempts. Please try again in a while." };

  const org = await rawDb.organization.findUnique({ where: { id: admin.orgId } });
  if (!org || !org.active) return { ok: false, error: "This account is switched off. Please contact support." };
  if (!mayBuy(plan, { planCode: org.planCode })) {
    return { ok: false, error: "You can renew your current pack here. To change to a different pack, please contact support." };
  }

  let orderId: string;
  try {
    orderId = await createRazorpayOrder(cfg, {
      amountPaise: plan.pricePaise,
      receipt: `org${org.id}-${Date.now()}`.slice(0, 40),
      notes: { orgId: String(org.id), plan: plan.code },
    });
  } catch (e) {
    console.error(e);
    return { ok: false, error: "Could not start the payment. Please try again." };
  }
  await rawDb.planOrder.create({ data: { orgId: org.id, planCode: plan.code, amountPaise: plan.pricePaise, razorpayOrderId: orderId } });
  const me = await rawDb.user.findUnique({ where: { id: admin.id }, select: { email: true } });
  return { ok: true, keyId: cfg.keyId, orderId, amountPaise: plan.pricePaise, planName: plan.name, name: admin.name, email: me?.email ?? "" };
}

/** Step 2: the browser reports a finished payment. The signature proves Razorpay (not the browser) says it is paid. */
export async function confirmPayment(orderId: string, paymentId: string, signature: string): Promise<{ ok: boolean; error?: string }> {
  const admin = await requireAdmin();
  const cfg = razorpayConfig();
  if (!cfg) return { ok: false, error: "Online payment is not available right now." };
  const order = await rawDb.planOrder.findUnique({ where: { razorpayOrderId: String(orderId).slice(0, 64) } });
  // an administrator can only confirm their own organisation's orders
  if (!order || order.orgId !== admin.orgId) return { ok: false, error: "This payment was not found." };
  if (!verifyPaymentSignature(order.razorpayOrderId, String(paymentId).slice(0, 64), String(signature).slice(0, 128), cfg.keySecret)) {
    return { ok: false, error: "The payment could not be verified. If money was taken it will be applied automatically; otherwise contact support." };
  }
  const result = await settleOrder(order.razorpayOrderId, String(paymentId), null);
  if (result === "unknown" || result === "mismatch") return { ok: false, error: "The payment could not be applied. Please contact support." };
  revalidatePath("/", "layout");
  return { ok: true };
}
