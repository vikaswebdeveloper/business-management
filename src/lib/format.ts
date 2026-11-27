export { money, money2, moneyCompact, qty } from "./money";
export { fmtDate, fmtDateTime } from "./dates";

/** change badge text: one decimal, ">999" if huge */
export function pctText(p: number): string {
  const a = Math.abs(p);
  return a > 999 ? ">999%" : `${a.toFixed(1)}%`;
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}
