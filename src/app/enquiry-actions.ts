"use server";

import { rawDb } from "@/lib/db-raw";
import { clientIp } from "@/lib/auth";
import { sendEmail } from "@/lib/email";
import { getSiteInfo } from "@/lib/site-settings";
import { TOPICS, TOPIC_LABEL } from "@/lib/enquiry";
import { hit } from "@/lib/throttle";
import type { ActionState } from "@/lib/action-types";

const EMAIL_RE = /^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/;

/** The public "write to us" form. Stored for the platform owner; also announced by email when email is set up. */
export async function sendEnquiry(fd: FormData): Promise<ActionState> {
  // a hidden field real people never fill in: robots do
  if (String(fd.get("website") ?? "") !== "") return { ok: true, at: Date.now() };
  const name = String(fd.get("name") ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
  const email = String(fd.get("email") ?? "").trim().toLowerCase().slice(0, 120);
  const phone = String(fd.get("phone") ?? "").replace(/[\s-]/g, "").slice(0, 16);
  const message = String(fd.get("message") ?? "").replace(/\r\n/g, "\n").trim().slice(0, 2000);
  const topicRaw = String(fd.get("topic") ?? "SUPPORT");
  const topic = (TOPICS as readonly string[]).includes(topicRaw) ? topicRaw : "SUPPORT";

  if (name.length < 2) return { ok: false, error: "Enter your name" };
  if (!EMAIL_RE.test(email)) return { ok: false, error: "Enter a valid email address so we can reply" };
  if (phone && !/^\+?\d{10,13}$/.test(phone)) return { ok: false, error: "Enter a valid mobile number, or leave it empty" };
  if (message.length < 10) return { ok: false, error: "Please write a few words about what you need" };

  const ip = await clientIp();
  if (!(await hit(`enquiry:ip:${ip}`, 5))) return { ok: false, error: "Too many messages. Please try again in a while." };

  await rawDb.enquiry.create({ data: { name, email, phone: phone || null, topic, message } });
  await sendEmail({
    kind: "ENQUIRY",
    to: (await getSiteInfo()).email,
    subject: `New enquiry: ${TOPIC_LABEL[topic]}`,
    text: `From: ${name} <${email}>${phone ? `, ${phone}` : ""}\n\n${message}`,
  });
  return { ok: true, at: Date.now() };
}
