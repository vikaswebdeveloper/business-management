import "server-only";

export type RazorpayConfig = { keyId: string; keySecret: string; webhookSecret: string; base: string };

/** null when payments are not set up (no keys): the app then refuses to start a payment. */
export function razorpayConfig(): RazorpayConfig | null {
  const keyId = process.env.RAZORPAY_KEY_ID ?? "";
  const keySecret = process.env.RAZORPAY_KEY_SECRET ?? "";
  if (!keyId || !keySecret) return null;
  return {
    keyId,
    keySecret,
    webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET ?? "",
    base: (process.env.RAZORPAY_API_BASE || "https://api.razorpay.com").replace(/\/+$/, ""),
  };
}

/** Creates an order on Razorpay. The amount is in paise. Returns the Razorpay order id. */
export async function createRazorpayOrder(cfg: RazorpayConfig, args: { amountPaise: number; receipt: string; notes: Record<string, string> }): Promise<string> {
  const res = await fetch(`${cfg.base}/v1/orders`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${cfg.keyId}:${cfg.keySecret}`).toString("base64")}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ amount: args.amountPaise, currency: "INR", receipt: args.receipt, notes: args.notes }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`Razorpay refused the order (${res.status})`);
  const body = (await res.json()) as { id?: unknown };
  if (typeof body.id !== "string" || !body.id) throw new Error("Razorpay sent no order id");
  return body.id;
}
