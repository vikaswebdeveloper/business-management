"use server";

import { revalidatePath, updateTag } from "next/cache";
import { rawDb } from "@/lib/db-raw";
import { requirePlatform } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { SITE_INFO_TAG, saveSiteInfo } from "@/lib/site-settings";
import { parseSiteSettings } from "@/lib/site-settings-input";
import type { ActionState } from "@/lib/action-types";

/** Saves the website details from Platform > Site settings. The public pages show them straight away. */
export async function saveSiteSettings(fd: FormData): Promise<ActionState> {
  const me = await requirePlatform();
  const parsed = parseSiteSettings((k) => {
    const v = fd.get(k);
    return v === null ? null : String(v);
  });
  if (!parsed.ok) return { ok: false, error: parsed.error };
  const keys = Object.keys(parsed.values);
  if (keys.length === 0) return { ok: false, error: "Nothing to save" };
  try {
    const before = await rawDb.siteSetting.findMany({ where: { key: { in: keys } } });
    await saveSiteInfo(parsed.values);
    await audit(rawDb, {
      userId: me.id,
      action: "UPDATE",
      entity: "site",
      summary: `Site settings changed: ${keys.join(", ")}`,
      before: JSON.stringify(Object.fromEntries(before.map((r) => [r.key, r.value]))),
      after: JSON.stringify(parsed.values),
    });
  } catch {
    return { ok: false, error: "Could not save. Please try again." };
  }
  updateTag(SITE_INFO_TAG);
  revalidatePath("/", "layout");
  return { ok: true, at: Date.now() };
}
