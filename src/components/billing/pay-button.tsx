"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { confirmPayment, startCheckout } from "@/app/billing-actions";

type RazorpayResponse = { razorpay_payment_id: string; razorpay_order_id: string; razorpay_signature: string };
type RazorpayCtor = new (opts: Record<string, unknown>) => { open(): void; on(ev: string, cb: (r: { error?: { description?: string } }) => void): void };
declare global {
  interface Window {
    Razorpay?: RazorpayCtor;
  }
}

function loadCheckout(): Promise<boolean> {
  if (window.Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => resolve(true);
    s.onerror = () => resolve(false);
    document.head.appendChild(s);
  });
}

/** Opens Razorpay Checkout for one plan. The price comes from the server, never from this page. */
export function PayButton({ planCode, label, variant = "default" }: { planCode: string; label: string; variant?: "default" | "outline" }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<{ kind: "error" | "ok"; text: string } | null>(null);

  function pay() {
    setMessage(null);
    start(async () => {
      const info = await startCheckout(planCode);
      if (!info.ok) return setMessage({ kind: "error", text: info.error });
      if (!(await loadCheckout()) || !window.Razorpay) return setMessage({ kind: "error", text: "Could not load the payment window. Check your connection and try again." });
      const rz = new window.Razorpay({
        key: info.keyId,
        order_id: info.orderId,
        amount: info.amountPaise,
        currency: "INR",
        name: "Business Manager",
        description: info.planName,
        prefill: { name: info.name, email: info.email },
        theme: { color: "#4f46e5" },
        handler: async (r: RazorpayResponse) => {
          const res = await confirmPayment(r.razorpay_order_id, r.razorpay_payment_id, r.razorpay_signature);
          if (res.ok) {
            setMessage({ kind: "ok", text: "Payment received. Your plan is active." });
            router.refresh();
          } else setMessage({ kind: "error", text: res.error ?? "Could not confirm the payment." });
        },
      });
      rz.on("payment.failed", (r) => setMessage({ kind: "error", text: r.error?.description ?? "The payment failed. You were not charged, or the amount will be returned by your bank." }));
      rz.open();
    });
  }

  return (
    <div className="grid gap-1.5">
      <Button type="button" variant={variant} onClick={pay} disabled={pending}>
        {pending ? "Please wait…" : label}
      </Button>
      {message && (
        <p role={message.kind === "error" ? "alert" : "status"} className={message.kind === "error" ? "text-xs text-red-600 dark:text-red-400" : "text-xs text-emerald-700 dark:text-emerald-400"}>
          {message.text}
        </p>
      )}
    </div>
  );
}
