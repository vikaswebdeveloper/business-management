import "server-only";
import { cache } from "react";
import { db } from "@/lib/db";
import { IMAGE_KEYS, isImageDataUrl } from "@/lib/print-options";

export type PrintImages = { logo: string | null; signature: string | null };

/** The logo and signature images (data URLs) of the current business, for the print pages and the settings form. */
export const getPrintImages = cache(async (): Promise<PrintImages> => {
  const rows = await db.setting.findMany({
    where: { key: { in: [...IMAGE_KEYS] } },
  });
  const m = new Map(rows.map((r) => [r.key, r.value]));
  const pick = (k: string) => {
    const v = m.get(k);
    return isImageDataUrl(v) ? v : null;
  };
  return { logo: pick("logo"), signature: pick("signature") };
});
