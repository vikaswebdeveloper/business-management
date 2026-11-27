import { MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { rowActionWhatsapp } from "@/components/forms/row-action-style";
import { normalizePhone, whatsappLink } from "@/lib/whatsapp";

export function WhatsAppIcon({ phone, text }: { phone: string | null | undefined; text: string }) {
  const hasNumber = normalizePhone(phone) !== null;
  return (
    <a
      href={whatsappLink(phone, text)}
      target="_blank"
      rel="noreferrer"
      aria-label="WhatsApp reminder"
      title={hasNumber ? "Send WhatsApp reminder" : "No valid number saved - WhatsApp opens and you pick the contact"}
      className={rowActionWhatsapp}
      data-wa
    >
      <MessageCircle />
    </a>
  );
}

export function WhatsAppButton({ phone, text }: { phone: string | null | undefined; text: string }) {
  const hasNumber = normalizePhone(phone) !== null;
  return (
    <Button
      variant="outline"
      render={
        <a
          href={whatsappLink(phone, text)}
          target="_blank"
          rel="noreferrer"
          title={hasNumber ? "Send WhatsApp reminder" : "No valid number saved - WhatsApp opens and you pick the contact"}
          data-wa
        />
      }
    >
      <MessageCircle className="size-4 text-emerald-600" />
      WhatsApp reminder
    </Button>
  );
}
