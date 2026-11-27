import "server-only";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import type { ActionState } from "@/lib/action-types";
import { InputError } from "@/lib/validate";

export type Tx = Prisma.TransactionClient;

export {
  InputError,
  dateOf,
  decimal,
  intId,
  linesTotal,
  oneOf,
  parseLines,
  str,
  type LineInput,
} from "@/lib/validate";

export async function run(fn: (tx: Tx) => Promise<void>): Promise<ActionState> {
  try {
    await db.$transaction(async (tx) => {
      await fn(tx);
    });
  } catch (e) {
    if (e instanceof InputError) return { ok: false, error: e.message };
    const code = (e as { code?: string })?.code;
    if (code === "P2002") return { ok: false, error: "This name already exists" };
    console.error(e);
    return { ok: false, error: "Could not save. Please try again." };
  }
  revalidatePath("/", "layout");
  return { ok: true, at: Date.now() };
}
