import "server-only";
import type { Prisma } from "@/generated/prisma/client";

type Json = Record<string, unknown>;

// works with the business-scoped client and with the plain client
type Tx = { auditLog: unknown };

const SKIP = new Set(["passwordHash", "createdAt", "createdById"]);

function plain(v: unknown): unknown {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "object") {
    // Prisma Decimal
    const o = v as { toString?: () => string; constructor?: { name?: string } };
    if (o.constructor?.name === "Decimal") return String(o.toString?.());
  }
  return v;
}

/** JSON snapshot: dates as ISO, Decimals as strings, relations and secrets removed */
export function snapshot(row: unknown, extra?: Json): string | null {
  if (!row || typeof row !== "object") return null;
  const out: Json = {};
  for (const [k, v] of Object.entries(row as Json)) {
    if (SKIP.has(k)) continue;
    if (v && typeof v === "object" && !(v instanceof Date) && (v as object).constructor?.name !== "Decimal") continue;
    out[k] = plain(v);
  }
  if (extra) Object.assign(out, extra);
  return JSON.stringify(out);
}

export async function audit(
  tx: Tx,
  entry: {
    userId: number | null;
    action: "CREATE" | "UPDATE" | "DELETE" | "ACTIVATE" | "DEACTIVATE" | "LOGIN" | "PASSWORD";
    entity: string;
    entityId?: number | null;
    /** only needed with the plain client; the business-scoped client fills it in by itself */
    businessId?: number | null;
    summary?: string | null;
    before?: string | null;
    after?: string | null;
  },
): Promise<void> {
  await (tx as unknown as Prisma.TransactionClient).auditLog.create({
    data: {
      userId: entry.userId,
      ...(entry.businessId !== undefined ? { businessId: entry.businessId } : {}),
      action: entry.action,
      entity: entry.entity,
      entityId: entry.entityId ?? null,
      summary: entry.summary ?? null,
      before: entry.before ?? null,
      after: entry.after ?? null,
    },
  });
}

/** "Grey Fabric 10×42.10; Cotton Yarn 2.5×300" */
export function itemsText(lines: { item: { name: string }; quantity: unknown; rate: unknown }[]): string {
  return lines.map((l) => `${l.item.name} ${String(l.quantity)}×${String(l.rate)}`).join("; ");
}
