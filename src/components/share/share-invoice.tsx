import { Send } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { rowActionWhatsapp } from "@/components/forms/row-action-style";
import { normalizePhone, whatsappLink } from "@/lib/whatsapp";
import { cn } from "@/lib/utils";

const hint = (phone: string | null | undefined) =>
  normalizePhone(phone) !== null ? "Share the invoice on WhatsApp" : "No valid number saved - WhatsApp opens and you pick the contact";

/** Small row action: sends the invoice (message and link) to the client on WhatsApp. */
export function ShareInvoiceIcon({ phone, text }: { phone: string | null | undefined; text: string }) {
  return (
    <a href={whatsappLink(phone, text)} target="_blank" rel="noreferrer" aria-label="Share invoice on WhatsApp" title={hint(phone)} className={rowActionWhatsapp} data-share-invoice>
      <Send />
    </a>
  );
}

/** Full button, for pages with room (the print page toolbar). */
export function ShareInvoiceButton({ phone, text, className }: { phone: string | null | undefined; text: string; className?: string }) {
  return (
    <a
      href={whatsappLink(phone, text)}
      target="_blank"
      rel="noreferrer"
      title={hint(phone)}
      className={cn(buttonVariants({ variant: "outline" }), "shrink-0", className)}
      data-share-invoice
    >
      <Send className="size-4 text-emerald-600" />
      Share on WhatsApp
    </a>
  );
}
