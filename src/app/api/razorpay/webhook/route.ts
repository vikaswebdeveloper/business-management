import { settleOrder } from "@/lib/billing";
import { razorpayConfig } from "@/lib/razorpay";
import { verifyWebhookSignature } from "@/lib/razorpay-crypto";

// Razorpay calls this when a payment succeeds, even if the customer closed the browser. It is the safety net.
export async function POST(req: Request) {
  const cfg = razorpayConfig();
  if (!cfg || !cfg.webhookSecret) return new Response("Not set up", { status: 503 });
  const raw = await req.text();
  if (raw.length > 200_000) return new Response("Too large", { status: 413 });
  if (!verifyWebhookSignature(raw, req.headers.get("x-razorpay-signature") ?? "", cfg.webhookSecret)) {
    return new Response("Bad signature", { status: 400 });
  }
  let body: { event?: string; payload?: { payment?: { entity?: { id?: string; order_id?: string; amount?: number; status?: string } } } };
  try {
    body = JSON.parse(raw);
  } catch {
    return new Response("Bad body", { status: 400 });
  }
  const p = body.payload?.payment?.entity;
  if ((body.event === "payment.captured" || body.event === "order.paid") && p?.id && p.order_id && typeof p.amount === "number") {
    await settleOrder(p.order_id, p.id, p.amount);
  }
  return new Response("ok");
}
