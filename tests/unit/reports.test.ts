import { describe, expect, it } from "vitest";
import { pageInfo, pageOf, paginate } from "@/lib/paginate";
import { foldToOther, monthlyBy, pctChange, previousRange } from "@/lib/report-math";
import { toISODate, utc } from "@/lib/dates";

describe("pagination", () => {
  it("page 2 of 387 shows 51-100", () => {
    const i = pageInfo(387, { page: "2" });
    expect([i.first, i.last, i.pages, i.skip]).toEqual([51, 100, 8, 50]);
  });
  it("clamps out-of-range pages", () => {
    expect(pageInfo(387, { page: "99" }).page).toBe(8);
  });
  it("junk means page 1", () => {
    expect(pageOf({ page: "abc" })).toBe(1);
    expect(pageOf({ page: "-4" })).toBe(1);
    expect(pageOf({})).toBe(1);
  });
  it("handles an empty list", () => {
    const i = pageInfo(0, {});
    expect([i.first, i.last, i.pages]).toEqual([0, 0, 1]);
    expect(paginate([], {}).rows).toEqual([]);
  });
  it("slices in memory", () => {
    const rows = Array.from({ length: 120 }, (_, n) => n);
    expect(paginate(rows, { page: "3" }).rows).toHaveLength(20);
  });
});

describe("foldToOther", () => {
  it("keeps the biggest and folds the rest", () => {
    const rows = Array.from({ length: 8 }, (_, i) => ({ name: `c${i}`, value: i + 1 }));
    const out = foldToOther(rows, 6);
    expect(out).toHaveLength(6);
    expect(out[5]).toEqual({ name: "Other", value: 1 + 2 + 3 });
  });
  it("leaves short lists alone", () => {
    expect(foldToOther([{ name: "a", value: 1 }], 6)).toHaveLength(1);
  });
});

describe("period comparison", () => {
  it("previous range has the same number of days right before", () => {
    const r = previousRange({ from: utc(2026, 5, 1), to: utc(2026, 5, 30) });
    expect([toISODate(r.from), toISODate(r.to)]).toEqual(["2026-05-02", "2026-05-31"]);
  });
  it("pctChange", () => {
    expect(pctChange(10, 0)).toBeNull();
    expect(pctChange(150, 100)).toBe(50);
    expect(pctChange(50, 100)).toBe(-50);
    expect(pctChange(20, -10)).toBe(300);
  });
});

describe("monthlyBy", () => {
  it("returns one row per month, including empty months", () => {
    const { data } = monthlyBy([{ date: utc(2026, 0, 5), amount: 10 }], utc(2026, 0, 1), utc(2026, 2, 31));
    expect(data.map((d) => d.month)).toEqual(["Jan 26", "Feb 26", "Mar 26"]);
    expect(data[1].Total).toBe(0);
  });
  it("folds extra groups into Other", () => {
    const rows = ["a", "b", "c", "d", "e"].map((g, i) => ({ date: utc(2026, 0, 5), amount: 10 - i, group: g }));
    const { groups, data } = monthlyBy(rows, utc(2026, 0, 1), utc(2026, 0, 31), 4);
    expect(groups).toEqual(["a", "b", "c", "Other"]);
    expect(data[0].Other).toBe(7 + 6);
  });
});
