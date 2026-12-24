import "server-only";
import { appUrl } from "@/lib/email";
import { invoiceShareText, signShareToken } from "@/lib/share-link";
import { addDays, fmtDate } from "@/lib/dates";
import { money } from "@/lib/money";

/** Setting key: "false" turns the public invoice links off for the business (they are on by default). */
export const SHARE_LINKS_KEY = "shareLinks";

export const shareLinksOn = (value: string | null | undefined) => value !== "false";

/** Public address of the read-only copy of a sale. */
export function invoiceShareUrl(businessId: number, outgoingId: number): string {
  return `${appUrl()}/i/${signShareToken(businessId, outgoingId)}`;
}

/** WhatsApp message for one sale: what was billed, when it is due, and (when links are on) where to see it. */
export function saleShareText(
  o: { id: number; date: Date; invoiceNo: string | null; challanNo: string | null; amount: unknown; tcs?: unknown; party: { name: string; creditDays: number } },
  business: { id: number; name: string; linksOn: boolean },
): string {
  // the client owes the bill and any TCS collected on it
  const owed = Number(o.amount) + Number(o.tcs ?? 0);
  return invoiceShareText({
    partyName: o.party.name,
    businessName: business.name,
    invoiceNo: o.invoiceNo ?? o.challanNo ?? `#${o.id}`,
    date: fmtDate(o.date),
    amount: money(owed),
    dueDate: o.party.creditDays > 0 ? fmtDate(addDays(o.date, o.party.creditDays)) : null,
    link: business.linksOn ? invoiceShareUrl(business.id, o.id) : "",
  });
}
