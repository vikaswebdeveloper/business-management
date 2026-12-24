"use server";

import { requireOwner } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { run } from "@/lib/action-helpers";
import type { ActionState } from "@/lib/action-types";
import { SHARE_LINKS_KEY } from "@/lib/share-link-server";

/** Turns the public invoice links (sent on WhatsApp) on or off. Off: every link already sent stops working. */
export async function setShareLinks(on: boolean): Promise<ActionState> {
  const user = await requireOwner();
  return run(async (tx) => {
    const old = await tx.setting.findFirst({ where: { key: SHARE_LINKS_KEY } });
    const value = on ? "true" : "false";
    if (old) await tx.setting.update({ where: { id: old.id }, data: { value } });
    else await tx.setting.create({ data: { key: SHARE_LINKS_KEY, value } });
    await audit(tx, {
      userId: user.id,
      action: "UPDATE",
      entity: "setting",
      summary: on ? "Turned invoice links on WhatsApp on" : "Turned invoice links on WhatsApp off",
    });
  });
}
