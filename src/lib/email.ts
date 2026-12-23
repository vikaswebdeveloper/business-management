import "server-only";
import { rawDb } from "@/lib/db-raw";
import { getSiteInfo } from "@/lib/site-settings";

/** Placeholder for the brand name in subjects and texts; sendEmail swaps in the name set by the platform owner. */
const BRAND = "{{brand}}";

export type MailKind = "VERIFY" | "RESET" | "EXISTS" | "ENQUIRY";
export type Mail = { to: string; subject: string; text: string; kind: MailKind };

/** Public address of the app, used inside email links. Set APP_URL in production. */
export function appUrl(): string {
  const raw = process.env.APP_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000");
  return raw.replace(/\/+$/, "");
}

/**
 * Sends one email.
 *  - EMAIL_MODE=outbox: saves it in the EmailOutbox table (tests and local trials).
 *  - RESEND_API_KEY set: sends through Resend (EMAIL_FROM must be a verified sender).
 *  - otherwise: nothing is sent; in development the message is printed to the terminal.
 * Never throws: a mail problem must not break sign-up. Returns whether it was handed over.
 */
export async function sendEmail(raw: Mail): Promise<boolean> {
  const brand = (await getSiteInfo()).name;
  const mail = { ...raw, subject: raw.subject.split(BRAND).join(brand), text: raw.text.split(BRAND).join(brand) };
  const ok = await deliver(mail, brand);
  const status = ok ? "SENT" : process.env.RESEND_API_KEY || process.env.EMAIL_MODE === "outbox" ? "FAILED" : "NOT_SENT";
  try {
    await rawDb.emailLog.create({ data: { toAddress: mail.to, subject: mail.subject, kind: mail.kind, status } });
  } catch (e) {
    console.error("Email log could not be written", e instanceof Error ? e.message : e);
  }
  return ok;
}

async function deliver(mail: Mail, brand: string): Promise<boolean> {
  try {
    if (process.env.EMAIL_MODE === "outbox") {
      await rawDb.emailOutbox.create({ data: { toAddress: mail.to, subject: mail.subject, body: mail.text } });
      return true;
    }
    const key = process.env.RESEND_API_KEY;
    if (key) {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from: process.env.EMAIL_FROM || `${brand.replace(/[<>"]/g, "")} <onboarding@resend.dev>`,
          to: [mail.to],
          subject: mail.subject,
          text: mail.text,
        }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) console.error("Email provider refused the message", res.status);
      return res.ok;
    }
    if (process.env.NODE_ENV !== "production") console.log(`\n[email to ${mail.to}] ${mail.subject}\n${mail.text}\n`);
    return false;
  } catch (e) {
    console.error("Email could not be sent", e instanceof Error ? e.message : e);
    return false;
  }
}

const sign = `\n\n- ${BRAND}`;

export const mails = {
  verify: (to: string, name: string, link: string): Mail => ({
    kind: "VERIFY",
    to,
    subject: `Confirm your email for ${BRAND}`,
    text: `Hello ${name},\n\nThank you for signing up. Please confirm your email address to finish creating your account:\n\n${link}\n\nThis link works for 24 hours. If you did not sign up, you can ignore this message.${sign}`,
  }),
  reset: (to: string, name: string, link: string): Mail => ({
    kind: "RESET",
    to,
    subject: `Reset your ${BRAND} password`,
    text: `Hello ${name},\n\nWe received a request to reset your password. Open this link to choose a new one:\n\n${link}\n\nThis link works for 1 hour and can be used once. If you did not ask for this, ignore this message: your password has not changed.${sign}`,
  }),
  exists: (to: string, name: string, loginLink: string): Mail => ({
    kind: "EXISTS",
    to,
    subject: `You already have a ${BRAND} account`,
    text: `Hello ${name},\n\nSomeone tried to sign up with this email address, but an account already exists. You can log in here:\n\n${loginLink}\n\nIf you forgot your password, use "Forgot password" on the login page. If this was not you, no action is needed.${sign}`,
  }),
};
