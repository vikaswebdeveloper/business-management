import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { rawDb } from "@/lib/db-raw";

export type TokenKind = "VERIFY" | "RESET";
const LIFETIME_MS: Record<TokenKind, number> = { VERIFY: 24 * 3600_000, RESET: 3600_000 };

const hashToken = (t: string) => createHash("sha256").update(t).digest("hex");

/** Makes a fresh one-time token (earlier unused ones of the same kind stop working). Returns the raw token for the link. */
export async function issueToken(userId: number, kind: TokenKind): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await rawDb.$transaction([
    rawDb.emailToken.deleteMany({ where: { userId, kind, usedAt: null } }),
    rawDb.emailToken.create({ data: { userId, kind, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + LIFETIME_MS[kind]) } }),
  ]);
  return token;
}

/** True if this token exists, is unused and not expired. Does not use it up. */
export async function tokenIsLive(token: string, kind: TokenKind): Promise<boolean> {
  if (!/^[A-Za-z0-9_-]{40,60}$/.test(token)) return false;
  const row = await rawDb.emailToken.findUnique({ where: { tokenHash: hashToken(token) } });
  return !!row && row.kind === kind && !row.usedAt && row.expiresAt.getTime() > Date.now();
}

/** Uses the token up (once only) and returns the user id, or null if it is not valid. */
export async function consumeToken(token: string, kind: TokenKind): Promise<number | null> {
  if (!/^[A-Za-z0-9_-]{40,60}$/.test(token)) return null;
  const tokenHash = hashToken(token);
  // updateMany with the conditions makes "use once" safe even if two requests arrive together
  const res = await rawDb.emailToken.updateMany({
    where: { tokenHash, kind, usedAt: null, expiresAt: { gt: new Date() } },
    data: { usedAt: new Date() },
  });
  if (res.count !== 1) return null;
  const row = await rawDb.emailToken.findUnique({ where: { tokenHash } });
  return row?.userId ?? null;
}
