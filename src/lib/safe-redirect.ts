/** Only local paths may be used after login. Blocks "//evil.com", backslash tricks, "http://..." and control characters. */
export function safeNext(next: string | null | undefined): string | null {
  if (!next) return null;
  if (next.length > 500) return null;
  if (!next.startsWith("/") || next.startsWith("//")) return null;
  for (const ch of next) {
    const c = ch.codePointAt(0)!;
    if (c < 32 || c === 127 || ch === "\\") return null;
  }
  return next;
}
