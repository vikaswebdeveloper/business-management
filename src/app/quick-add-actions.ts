"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser, isOwner, requireOwner } from "@/lib/auth";
import { db } from "@/lib/db";
import { audit, snapshot } from "@/lib/audit";
import { InputError, decimal, oneOf, str } from "@/lib/validate";
import { ReadOnlyError } from "@/lib/tenant";
import { parseItemExtra, parseItemGst, parsePartyGst } from "@/lib/gst-input";
import { GST_STATES } from "@/lib/gst";

// Adding a new product, client or supplier from inside a sale, purchase or return, without leaving the form.
// Same rules as Settings: only the owner (or the administrator) adds them.

export type QuickItem = {
  id: number;
  name: string;
  unit: string;
  defaultRate: number;
  purchaseRate: number;
  hsn: string | null;
  gstRate: number;
  cessRate: number;
  taxability: string;
  rateIncludesTax: boolean;
  cessPerUnit: number;
  isService: boolean;
  active: boolean;
};
export type QuickParty = { id: number; name: string; city: string | null; state: string | null; type: string; gstType: string; gstin: string | null; stateCode: string | null; active: boolean };

type Result<T> = { ok: true; record: T } | { ok: false; error: string };

async function guard<T>(fn: () => Promise<T>): Promise<Result<T>> {
  try {
    const record = await fn();
    revalidatePath("/", "layout");
    return { ok: true, record };
  } catch (e) {
    if (e instanceof InputError) return { ok: false, error: e.message };
    if (e instanceof ReadOnlyError) return { ok: false, error: "Your plan has ended, so records can only be viewed. Renew your plan to make changes." };
    if ((e as { code?: string })?.code === "P2002") return { ok: false, error: "This name already exists" };
    console.error(e);
    return { ok: false, error: "Could not save. Please try again." };
  }
}

/** Whether the person may add products and parties from an entry form. */
export async function quickAddAllowed(): Promise<boolean> {
  const me = await getCurrentUser();
  return !!me?.business && isOwner(me);
}

export async function quickAddItem(fd: FormData): Promise<Result<QuickItem>> {
  const user = await requireOwner();
  return guard(async () => {
    const gst = parseItemGst(fd);
    const extra = parseItemExtra(fd);
    const data = {
      name: str(fd, "name", true),
      unit: str(fd, "unit") ?? (extra.isService ? "Nos" : "Pcs"),
      defaultRate: decimal(fd, "defaultRate"),
      purchaseRate: decimal(fd, "purchaseRate"),
      ...gst,
      ...extra,
    };
    return db.$transaction(async (tx) => {
      const row = await tx.item.create({ data });
      await audit(tx, { userId: user.id, action: "CREATE", entity: "item", entityId: row.id, summary: `Added item ${row.name}`, after: snapshot(row) });
      return {
        id: row.id,
        name: row.name,
        unit: row.unit,
        defaultRate: Number(row.defaultRate),
        purchaseRate: Number(row.purchaseRate),
        hsn: row.hsn,
        gstRate: Number(row.gstRate),
        cessRate: Number(row.cessRate),
        taxability: row.taxability,
        rateIncludesTax: row.rateIncludesTax,
        cessPerUnit: Number(row.cessPerUnit),
        isService: row.isService,
        active: true,
      };
    });
  });
}

export async function quickAddParty(fd: FormData): Promise<Result<QuickParty>> {
  const user = await requireOwner();
  return guard(async () => {
    const type = oneOf(fd, "type", ["CLIENT", "SUPPLIER"] as const, "CLIENT");
    const gst = parsePartyGst(fd);
    const data = {
      type,
      name: str(fd, "name", true),
      phone: str(fd, "phone"),
      city: str(fd, "city"),
      // the state name list (used by filters and the ledger) follows the GST state
      state: gst.stateCode ? (GST_STATES[gst.stateCode] ?? null) : null,
      ...gst,
    };
    return db.$transaction(async (tx) => {
      const row = await tx.party.create({ data });
      await audit(tx, { userId: user.id, action: "CREATE", entity: "party", entityId: row.id, summary: `Added ${type === "CLIENT" ? "client" : "supplier"} ${row.name}`, after: snapshot(row) });
      return { id: row.id, name: row.name, city: row.city, state: row.state, type: row.type, gstType: row.gstType, gstin: row.gstin, stateCode: row.stateCode, active: true };
    });
  });
}
