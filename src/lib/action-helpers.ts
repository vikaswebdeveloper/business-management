import "server-only";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { rawDb } from "@/lib/db-raw";
import type { Prisma } from "@/generated/prisma/client";
import type { ActionState } from "@/lib/action-types";
import { InputError } from "@/lib/validate";
import { ReadOnlyError } from "@/lib/tenant";

/** The transaction handed to every action: it only ever sees the current business's data. */
// type-only probe (never called): the transaction client type that db.$transaction hands to its callback
// eslint-disable-next-line @typescript-eslint/no-unused-vars
const probeTx = () => db.$transaction(async (tx) => tx);
export type Tx = Awaited<ReturnType<typeof probeTx>>;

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

type IdList = (number | null | undefined)[];

/**
 * Ids typed into a form are not trusted. Each one must belong to the current business, otherwise someone could link an
 * entry to another business's client, item or list value just by changing a number.
 */
export async function assertOwned(
  tx: Tx,
  ids: { option?: IdList; item?: IdList; party?: IdList; staff?: IdList },
): Promise<void> {
  const uniq = (l?: IdList) => [...new Set((l ?? []).filter((x): x is number => typeof x === "number"))];
  const check = async (label: string, list: number[], count: (ids: number[]) => Promise<number>) => {
    if (list.length && (await count(list)) !== list.length) throw new InputError(`${label} is not valid`);
  };
  await check("The selected list value", uniq(ids.option), (x) => tx.option.count({ where: { id: { in: x } } }));
  await check("The selected item", uniq(ids.item), (x) => tx.item.count({ where: { id: { in: x } } }));
  await check("The selected party", uniq(ids.party), (x) => tx.party.count({ where: { id: { in: x } } }));
  await check("The selected staff member", uniq(ids.staff), (x) => tx.staff.count({ where: { id: { in: x } } }));
}

/** fn may return the id of the record it created, which is passed back to the form. */
export async function run(fn: (tx: Tx) => Promise<void | number>): Promise<ActionState> {
  let id: number | undefined;
  try {
    await db.$transaction(async (tx) => {
      const r = await fn(tx);
      if (typeof r === "number") id = r;
    });
  } catch (e) {
    if (e instanceof InputError) return { ok: false, error: e.message };
    if (e instanceof ReadOnlyError) return { ok: false, error: "Your plan has ended, so records can only be viewed. Renew your plan to make changes." };
    const code = (e as { code?: string })?.code;
    if (code === "P2002") return { ok: false, error: "This name already exists" };
    console.error(e);
    return { ok: false, error: "Could not save. Please try again." };
  }
  revalidatePath("/", "layout");
  return { ok: true, at: Date.now(), ...(id !== undefined ? { id } : {}) };
}

/** Same as run(), for work that is not inside one business (organisations, businesses, users). Uses the plain client. */
export async function runPlain(fn: (tx: Prisma.TransactionClient) => Promise<void>): Promise<ActionState> {
  try {
    await rawDb.$transaction(async (tx) => {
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
