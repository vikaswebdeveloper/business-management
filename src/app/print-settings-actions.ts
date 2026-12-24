"use server";

import { requireOwner } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { InputError, run, type Tx } from "@/lib/action-helpers";
import type { ActionState } from "@/lib/action-types";
import { IMAGE_KEYS, IMAGE_LABEL, IMAGE_LIMITS, PAPERS, checkImage, cleanMultiline, isValidUpiId, toDataUrl, type ImageKey } from "@/lib/print-options";

const TERMS_MAX = 1000;

async function put(tx: Tx, key: string, value: string) {
  const existing = await tx.setting.findFirst({ where: { key } });
  if (existing) await tx.setting.update({ where: { id: existing.id }, data: { value } });
  else await tx.setting.create({ data: { key, value } });
}

const oneLine = (v: FormDataEntryValue | null, max: number) => cleanMultiline(typeof v === "string" ? v : "", max).replace(/\n+/g, " ");

/** Terms, signatory, default paper and UPI details printed on invoices. Owner only. */
export async function savePrintSettings(fd: FormData): Promise<ActionState> {
  const user = await requireOwner();
  return run(async (tx) => {
    const rawTerms = fd.get("invoiceTerms");
    if (typeof rawTerms === "string" && rawTerms.replace(/\r\n?/g, "\n").trim().length > TERMS_MAX)
      throw new InputError(`Terms and conditions are too long (max ${TERMS_MAX} characters)`);
    const paper = String(fd.get("printPaper") ?? "a4");
    if (!PAPERS.some((p) => p.value === paper)) throw new InputError("Choose a paper size");
    const upiId = oneLine(fd.get("upiId"), 100).replace(/\s+/g, "");
    if (upiId && !isValidUpiId(upiId)) throw new InputError("UPI ID must look like name@bank");
    const values: Record<string, string> = {
      invoiceTerms: cleanMultiline(rawTerms, TERMS_MAX),
      signatoryName: oneLine(fd.get("signatoryName"), 100),
      printPaper: paper,
      upiId,
      upiName: oneLine(fd.get("upiName"), 60),
    };
    const before = await tx.setting.findMany({
      where: { key: { in: Object.keys(values) } },
    });
    for (const [k, v] of Object.entries(values)) await put(tx, k, v);
    await audit(tx, {
      userId: user.id,
      action: "UPDATE",
      entity: "setting",
      summary: "Edited printing settings",
      before: JSON.stringify(Object.fromEntries(before.map((b) => [b.key, b.value]))),
      after: JSON.stringify(values),
    });
  });
}

function imageKey(v: FormDataEntryValue | null): ImageKey {
  if (typeof v === "string" && (IMAGE_KEYS as readonly string[]).includes(v)) return v as ImageKey;
  throw new InputError("Unknown image");
}

/** Uploads the logo or the signature: PNG, JPEG or WebP, checked by its bytes, up to 200 KB (logo) or 100 KB. */
export async function savePrintImage(fd: FormData): Promise<ActionState> {
  const user = await requireOwner();
  return run(async (tx) => {
    const key = imageKey(fd.get("kind"));
    const file = fd.get("file");
    if (!(file instanceof File) || file.size === 0) throw new InputError(`${IMAGE_LABEL[key]}: choose a file`);
    // refuse big files before reading them
    if (file.size > IMAGE_LIMITS[key]) throw new InputError(`${IMAGE_LABEL[key]} is too large (max ${Math.round(IMAGE_LIMITS[key] / 1024)} KB)`);
    const bytes = new Uint8Array(await file.arrayBuffer());
    const r = checkImage(bytes, IMAGE_LIMITS[key], IMAGE_LABEL[key]);
    if (!r.ok) throw new InputError(r.error);
    await put(tx, key, toDataUrl(bytes, r.type));
    await audit(tx, {
      userId: user.id,
      action: "UPDATE",
      entity: "setting",
      summary: `Uploaded the ${IMAGE_LABEL[key].toLowerCase()} for invoices (${Math.round(bytes.length / 1024)} KB)`,
    });
  });
}

/** Removes the logo or the signature. */
export async function removePrintImage(fd: FormData): Promise<ActionState> {
  const user = await requireOwner();
  return run(async (tx) => {
    const key = imageKey(fd.get("kind"));
    await tx.setting.deleteMany({ where: { key } });
    await audit(tx, {
      userId: user.id,
      action: "UPDATE",
      entity: "setting",
      summary: `Removed the ${IMAGE_LABEL[key].toLowerCase()} from invoices`,
    });
  });
}
