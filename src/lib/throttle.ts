import "server-only";
import { rawDb } from "@/lib/db-raw";
import { afterFailure, isLockedState } from "@/lib/rate-limit";

const WINDOW_MS = 60 * 60 * 1000;

/**
 * Counts one use of an action (signup, password reset mail...). Returns false when the limit
 * is reached: the caller must refuse. Counts start again after an hour without use.
 */
export async function hit(key: string, max: number): Promise<boolean> {
  const old = await rawDb.loginAttempt.findUnique({ where: { key } });
  if (isLockedState(old)) return false;
  const stale = old && Date.now() - old.updatedAt.getTime() > WINDOW_MS;
  const next = afterFailure(stale ? null : old, max);
  await rawDb.loginAttempt.upsert({ where: { key }, update: next, create: { key, ...next } });
  return true;
}
