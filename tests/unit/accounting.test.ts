import { describe, expect, it } from "vitest";
import { averageCosts, costOfSales } from "@/lib/report-math";

describe("average purchase cost", () => {
  it("weights every purchase by quantity", () => {
    // 100 at 40 and 50 at 52: (4000 + 2600) / 150 = 44
    const c = averageCosts([{ itemId: 1, fallback: 0 }], [{ itemId: 1, qty: 150, amount: 6600 }]);
    expect(c.get(1)).toBe(44);
  });
  it("uses the price-list purchase price for an item never bought", () => {
    const c = averageCosts([{ itemId: 2, fallback: 35 }], []);
    expect(c.get(2)).toBe(35);
  });
});

describe("cost of goods sold", () => {
  const cost = new Map([
    [1, 44],
    [2, 35],
  ]);

  it("charges only what was sold, not what was bought", () => {
    // bought 150 but sold 30: cost is 30 x 44, the rest is still stock
    expect(costOfSales(cost, { sold: [{ itemId: 1, qty: 30 }], returnedByClients: [], adjusted: [] })).toEqual({ cogs: 1320, stockLoss: 0 });
  });

  it("goods a client returns are taken off the cost again", () => {
    const r = costOfSales(cost, { sold: [{ itemId: 1, qty: 30 }], returnedByClients: [{ itemId: 1, qty: 5 }], adjusted: [] });
    expect(r.cogs).toBe(25 * 44);
  });

  it("damaged or missing stock is a loss, extra stock found is a gain", () => {
    const r = costOfSales(cost, {
      sold: [],
      returnedByClients: [],
      adjusted: [
        { itemId: 1, qty: -4 }, // damaged
        { itemId: 2, qty: 2 }, // excess found
      ],
    });
    expect(r.stockLoss).toBe(4 * 44 - 2 * 35);
  });

  it("rounds to paise", () => {
    const r = costOfSales(new Map([[1, 10 / 3]]), { sold: [{ itemId: 1, qty: 1 }], returnedByClients: [], adjusted: [] });
    expect(r.cogs).toBe(3.33);
  });
});
