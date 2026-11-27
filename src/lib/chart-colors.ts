// Plain module (not "use client") so server pages can read it.
export const SERIES = [
  "var(--series-1)",
  "var(--series-2)",
  "var(--series-3)",
  "var(--series-4)",
  "var(--series-5)",
  "var(--series-6)",
];

export const CRITICAL = "var(--status-critical)";
export const WARNING = "var(--status-warning)";
export const GOOD = "var(--status-good)";

export function seriesColor(i: number): string {
  return SERIES[i % SERIES.length];
}
