/** Normalise an Indian phone number for wa.me links. Returns null when it cannot be used. */
export function normalizePhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const d = raw.replace(/\D/g, "");
  if (/^[6-9]\d{9}$/.test(d)) return `91${d}`;
  if (/^0[6-9]\d{9}$/.test(d)) return `91${d.slice(1)}`;
  if (/^91[6-9]\d{9}$/.test(d)) return d;
  if (d.length >= 11 && d.length <= 15 && !d.startsWith("0")) return d;
  return null;
}

export const DEFAULT_WHATSAPP_TEMPLATE =
  "Namaste {name} ji, this is a gentle reminder that {amount} is pending in your account with {business} as on {date}. Kindly arrange the payment at the earliest. Thank you!";

export function fillTemplate(
  template: string,
  vars: { name: string; amount: string; overdue?: string; business: string; date: string; oldest?: string | null },
): string {
  return template
    .replaceAll("{oldest}", vars.oldest || vars.date)
    .replaceAll("{name}", vars.name)
    .replaceAll("{amount}", vars.amount)
    .replaceAll("{overdue}", vars.overdue ?? vars.amount)
    .replaceAll("{business}", vars.business)
    .replaceAll("{date}", vars.date);
}

export function whatsappLink(phone: string | null | undefined, text: string): string {
  const n = normalizePhone(phone);
  const q = `text=${encodeURIComponent(text)}`;
  return n ? `https://wa.me/${n}?${q}` : `https://wa.me/?${q}`;
}

/**
 * Payment reminder: the owner's template, plus the date of the oldest unpaid bill when the template does not mention it
 * itself ({oldest}), so the client knows which bills are meant.
 */
export function reminderText(
  template: string,
  vars: { name: string; amount: string; overdue?: string; business: string; date: string; oldest?: string | null },
): string {
  const text = fillTemplate(template, vars);
  if (!vars.oldest || template.includes("{oldest}")) return text;
  const note = ` The oldest unpaid bill is dated ${vars.oldest}.`;
  const thanks = text.lastIndexOf(" Thank you");
  return thanks > 0 ? text.slice(0, thanks) + note + text.slice(thanks) : text + note;
}
