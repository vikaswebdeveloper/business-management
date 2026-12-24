// Print options for invoices and notes: logo and signature images, paper size, copies (rule 48) and UPI payment.
// Pure functions only, shared by the settings form, the server actions and the print pages.

/** Images kept as data URLs in Setting rows. They are never part of getBusiness(), which every page loads. */
export const IMAGE_KEYS = ["logo", "signature"] as const;
export type ImageKey = (typeof IMAGE_KEYS)[number];

export const IMAGE_LIMITS: Record<ImageKey, number> = {
  logo: 200 * 1024,
  signature: 100 * 1024,
};
export const IMAGE_LABEL: Record<ImageKey, string> = {
  logo: "Logo",
  signature: "Signature",
};

export type ImageType = "image/png" | "image/jpeg" | "image/webp";

/** The image type from the file's first bytes (never from its name or the browser's claim). */
export function sniffImage(b: Uint8Array): ImageType | null {
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a)
    return "image/png";
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  // RIFF....WEBP
  if (b.length >= 12 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50)
    return "image/webp";
  return null;
}

/** Checks an uploaded image: PNG, JPEG or WebP by its bytes, not empty, at most maxBytes. */
export function checkImage(b: Uint8Array, maxBytes: number, label = "The image"): { ok: true; type: ImageType } | { ok: false; error: string } {
  if (!b.length) return { ok: false, error: `${label}: choose a file` };
  if (b.length > maxBytes)
    return {
      ok: false,
      error: `${label} is too large (max ${Math.round(maxBytes / 1024)} KB)`,
    };
  const type = sniffImage(b);
  if (!type) return { ok: false, error: `${label} must be a PNG, JPEG or WebP image` };
  return { ok: true, type };
}

/** A data URL for a checked image. */
export function toDataUrl(b: Uint8Array, type: ImageType): string {
  let bin = "";
  for (let i = 0; i < b.length; i += 0x8000) bin += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return `data:${type};base64,${btoa(bin)}`;
}

/** Only data URLs this app made are ever put in an img tag. */
export const isImageDataUrl = (v: string | null | undefined): v is string => !!v && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v);

// ------------------------------------------------------------------ paper and copies

export const PAPERS = [
  { value: "a4", label: "A4" },
  { value: "a5", label: "A5" },
  { value: "thermal", label: "80 mm thermal" },
] as const;
export type Paper = (typeof PAPERS)[number]["value"];

export function parsePaper(v: unknown, fallback: string | null | undefined = "a4"): Paper {
  const ok = (x: unknown): x is Paper => PAPERS.some((p) => p.value === x);
  if (ok(v)) return v;
  return ok(fallback) ? fallback : "a4";
}

/** CSS @page size for each paper. Thermal rolls are 80 mm wide and as long as the bill. */
export const PAGE_CSS: Record<Paper, string> = {
  a4: "size: A4; margin: 12mm",
  a5: "size: A5; margin: 8mm",
  thermal: "size: 80mm auto; margin: 3mm",
};

/** Rule 48 of the CGST rules: an invoice for goods is made in triplicate, each copy marked. */
export const COPY_LABELS = ["Original for recipient", "Duplicate for transporter", "Triplicate for supplier"] as const;

export function parseCopies(v: unknown): 1 | 2 | 3 {
  const n = Number(v);
  return n === 2 || n === 3 ? n : 1;
}

// ------------------------------------------------------------------ UPI

/** A UPI ID looks like name@bank: letters, digits, dot, dash or underscore, then @ and the bank's handle. */
export function isValidUpiId(v: string | null | undefined): boolean {
  return /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z][a-zA-Z0-9.-]{1,64}$/.test((v ?? "").trim());
}

/** The upi://pay link any UPI app opens with the payee, amount and invoice number filled in. */
export function upiLink(p: { id: string; name?: string | null; amount?: number; note?: string | null }): string {
  const q: string[] = [`pa=${encodeURIComponent(p.id.trim())}`];
  if (p.name) q.push(`pn=${encodeURIComponent(p.name.trim())}`);
  if (p.amount && p.amount > 0) q.push(`am=${p.amount.toFixed(2)}`);
  q.push("cu=INR");
  if (p.note) q.push(`tn=${encodeURIComponent(p.note.trim().slice(0, 60))}`);
  return `upi://pay?${q.join("&")}`;
}

/** Terms are free text over several lines: keep printable characters and line breaks, at most 1000 characters. */
export function cleanMultiline(v: unknown, max: number): string {
  if (typeof v !== "string") return "";
  let out = "";
  for (const ch of v.replace(/\r\n?/g, "\n")) {
    const c = ch.codePointAt(0)!;
    if ((c < 32 && c !== 10) || c === 127) continue;
    out += ch;
  }
  return out
    .split("\n")
    .map((l) => l.trimEnd())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, max);
}
