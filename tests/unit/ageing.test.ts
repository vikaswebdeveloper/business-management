import { describe, expect, it } from "vitest";
import { ageBills } from "@/lib/report-math";
import { addDays, utc } from "@/lib/dates";
import { normalizePhone, whatsappLink, fillTemplate } from "@/lib/whatsapp";

const asOf = utc(2026, 10, 26);
const ago = (n: number) => addDays(asOf, -n);

describe("ageBills buckets", () => {
  const one = (daysOld: number, creditDays = 0) => ageBills([{ date: ago(daysOld), amount: 100 }], 0, creditDays, asOf);
  it("0 days old with 0 credit days is not due", () => expect(one(0).notDue).toBe(100));
  it("1 day overdue", () => expect(one(1).d1_30).toBe(100));
  it("30 days overdue", () => expect(one(30).d1_30).toBe(100));
  it("31 days overdue", () => expect(one(31).d31_60).toBe(100));
  it("90 days overdue", () => expect(one(90).d61_90).toBe(100));
  it("91 days overdue", () => expect(one(91).d90plus).toBe(100));
  it("credit days push bills into not due", () => expect(one(20, 30).notDue).toBe(100));
});

describe("ageBills FIFO", () => {
  it("pays the oldest bills first", () => {
    const r = ageBills(
      [
        { date: ago(130), amount: 10000 },
        { date: ago(70), amount: 5000 },
        { date: ago(10), amount: 8000 },
      ],
      12000,
      30,
      asOf,
    );
    expect(r.notDue).toBe(8000);
    expect(r.d31_60).toBe(3000);
    expect(r.total).toBe(11000);
    expect(r.oldestOverdueDays).toBe(40);
  });
  it("no payments keeps every bill", () => {
    const r = ageBills([{ date: ago(40), amount: 500 }], 0, 30, asOf);
    expect(r.total).toBe(500);
    expect(r.d1_30).toBe(500);
  });
  it("overpayment becomes an advance", () => {
    const r = ageBills([{ date: ago(5), amount: 100 }], 250, 30, asOf);
    expect(r.total).toBe(0);
    expect(r.advance).toBe(150);
  });
  it("keeps paise exact", () => {
    const r = ageBills([{ date: ago(5), amount: 0.1 }, { date: ago(4), amount: 0.2 }], 0, 30, asOf);
    expect(r.total).toBe(0.3);
  });
  it("a negative opening balance counts as credit", () => {
    const r = ageBills([{ date: ago(100), amount: -500 }, { date: ago(10), amount: 800 }], 0, 30, asOf);
    expect(r.total).toBe(300);
  });
});

describe("whatsapp", () => {
  it("normalises Indian numbers", () => {
    expect(normalizePhone("9825012345")).toBe("919825012345");
    expect(normalizePhone("09825012345")).toBe("919825012345");
    expect(normalizePhone("+91 98250 12345")).toBe("919825012345");
    expect(normalizePhone("0261 2345678")).toBeNull();
    expect(normalizePhone("")).toBeNull();
    expect(normalizePhone("12345")).toBeNull();
    expect(normalizePhone("14155550123")).toBe("14155550123");
  });
  it("builds links", () => {
    expect(whatsappLink("9825012345", "Hi there")).toBe("https://wa.me/919825012345?text=Hi%20there");
    expect(whatsappLink(null, "Hi")).toBe("https://wa.me/?text=Hi");
  });
  it("fills the template", () => {
    const t = fillTemplate("{name} owes {amount} ({overdue}) to {business} on {date}", {
      name: "A",
      amount: "₹10",
      business: "B",
      date: "today",
    });
    expect(t).toBe("A owes ₹10 (₹10) to B on today");
  });
});
