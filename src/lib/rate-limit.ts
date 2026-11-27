export type AttemptState = { count: number; lockedUntil: Date | null };

export const USER_MAX_FAILS = 5;
export const IP_MAX_FAILS = 25;
export const LOCK_MS = 15 * 60 * 1000;

export function isLockedState(s: AttemptState | null | undefined, now = new Date()): boolean {
  return !!s?.lockedUntil && s.lockedUntil.getTime() > now.getTime();
}

/** Next state after one more failed attempt. An expired lock starts counting from zero again. */
export function afterFailure(s: AttemptState | null | undefined, max: number, now = new Date()): AttemptState {
  const fresh = !s || (s.lockedUntil && s.lockedUntil.getTime() <= now.getTime());
  const count = (fresh ? 0 : s.count) + 1;
  return { count, lockedUntil: count >= max ? new Date(now.getTime() + LOCK_MS) : null };
}
