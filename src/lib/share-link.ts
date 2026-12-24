import { createHash, createHmac, timingSafeEqual } from "node:crypto";

// Links to a read-only copy of an invoice (/i/<token>), sent to clients on WhatsApp. The token names the business and
// the sale and is signed with a server secret, so ids cannot be guessed or changed. Nothing secret is in the token.

/**
 * The signing key: SHARE_SECRET when set, else derived (one-way) from another server-only secret, so links keep working
 * on a deployment that has not set SHARE_SECRET. The secret itself never leaves the server.
 */
export function shareSecret(env: Record<string, string | undefined> = process.env): string {
  if (env.SHARE_SECRET) return env.SHARE_SECRET;
  const base = env.CRON_SECRET || env.RAZORPAY_KEY_SECRET || env.DATABASE_URL || "business-manager-local";
  return createHash("sha256").update(`share-link|${base}`).digest("base64url");
}

const signature = (businessId: number, outgoingId: number, secret: string) =>
  createHmac("sha256", secret).update(`inv:${businessId}:${outgoingId}`).digest("base64url");

/** Token for one invoice: "<businessId>-<outgoingId>-<signature>". */
export function signShareToken(businessId: number, outgoingId: number, secret = shareSecret()): string {
  return `${businessId}-${outgoingId}-${signature(businessId, outgoingId, secret)}`;
}

/** The business and sale a token names, or null when it is malformed or the signature does not match. */
export function verifyShareToken(token: string, secret = shareSecret()): { businessId: number; outgoingId: number } | null {
  const m = /^([1-9]\d{0,9})-([1-9]\d{0,9})-([A-Za-z0-9_-]{43})$/.exec(token);
  if (!m) return null;
  const businessId = Number(m[1]);
  const outgoingId = Number(m[2]);
  const expected = Buffer.from(signature(businessId, outgoingId, secret));
  const given = Buffer.from(m[3]);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  return { businessId, outgoingId };
}

/** Message sent with an invoice on WhatsApp. */
export function invoiceShareText(v: {
  partyName: string;
  businessName: string;
  invoiceNo: string;
  date: string;
  amount: string;
  /** date the payment is due, when the client has credit days */
  dueDate?: string | null;
  /** public invoice link; empty when sharing links are turned off */
  link: string;
}): string {
  const due = v.dueDate ? ` Payment due by ${v.dueDate}.` : "";
  // without a link (sharing links turned off) the message only has the bill details
  const link = v.link ? ` View or download it here: ${v.link}` : "";
  return `Namaste ${v.partyName} ji, please find invoice ${v.invoiceNo} dated ${v.date} for ${v.amount} from ${v.businessName}.${due}${link} Thank you!`;
}
