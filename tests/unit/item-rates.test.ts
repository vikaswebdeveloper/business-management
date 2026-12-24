import { describe, expect, it } from "vitest";
import { itemOn, pickRate, rateError, toDatedRate } from "@/lib/item-rates";

const d = (s: string) => new Date(`${s}T00:00:00.000Z`);
const rates = [
  toDatedRate({ fromDate: d("2025-09-22"), gstRate: "5", cessRate: "0", cessPerUnit: "0" }),
  toDatedRate({ fromDate: d("2024-04-01"), gstRate: "12", cessRate: "1", cessPerUnit: "0.5" }),
];

describe("rate history", () => {
  it("picks the latest rate that has started on the entry date", () => {
    expect(pickRate(rates, d("2025-09-21"))?.gstRate).toBe(12);
    expect(pickRate(rates, d("2025-09-22"))?.gstRate).toBe(5);
    expect(pickRate(rates, d("2026-01-01"))?.gstRate).toBe(5);
    expect(pickRate(rates, d("2024-03-31"))).toBeNull();
  });

  it("replaces the item's rates only when a dated rate applies", () => {
    const item = { id: 1, gstRate: "18", cessRate: "0", cessPerUnit: "0" };
    expect(itemOn(item, rates, d("2024-03-31"))).toBe(item);
    expect(itemOn(item, rates, d("2024-06-01"))).toMatchObject({ id: 1, gstRate: "12", cessRate: "1", cessPerUnit: "0.5" });
  });

  it("checks rates against the GST rates in law", () => {
    expect(rateError({ gstRate: 18, cessRate: 0, cessPerUnit: 0, fromDate: d("2025-01-01") })).toBeNull();
    expect(rateError({ gstRate: 17, cessRate: 0, cessPerUnit: 0, fromDate: d("2025-01-01") })).toMatch(/GST rate/);
    expect(rateError({ gstRate: 18, cessRate: -1, cessPerUnit: 0, fromDate: d("2025-01-01") })).toMatch(/Cess/);
    expect(rateError({ gstRate: 18, cessRate: 0, cessPerUnit: 0, fromDate: null })).toMatch(/date/);
  });
});
