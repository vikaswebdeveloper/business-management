import { describe, expect, it } from "vitest";
import { createHmac } from "node:crypto";
import { GRACE_DAYS, PLANS, addMonths, mayBuy, nextPeriod, planByCode, rupeesText, subscriptionState } from "../../src/lib/plans";
import { verifyPaymentSignature, verifyWebhookSignature } from "../../src/lib/razorpay-crypto";

const D = (s: string) => new Date(s);

describe("plan prices", () => {
  it("match the price list, in paise", () => {
    expect(planByCode("S1M")?.pricePaise).toBe(50_000);
    expect(planByCode("S1Y")?.pricePaise).toBe(500_000);
    expect(planByCode("S5M")?.pricePaise).toBe(200_000);
    expect(planByCode("S5Y")?.pricePaise).toBe(2_000_000);
    expect(PLANS).toHaveLength(4);
  });
  it("rejects unknown codes", () => {
    expect(planByCode("S1M; DROP")).toBeUndefined();
    expect(planByCode(undefined)).toBeUndefined();
  });
  it("formats rupees with Indian grouping", () => {
    expect(rupeesText(2_000_000)).toBe("₹20,000");
    expect(rupeesText(50_000)).toBe("₹500");
  });
});

describe("addMonths", () => {
  it("keeps the day and clamps to month end", () => {
    expect(addMonths(D("2026-01-15T10:00:00Z"), 1).toISOString()).toBe("2026-02-15T10:00:00.000Z");
    expect(addMonths(D("2026-01-31T00:00:00Z"), 1).toISOString()).toBe("2026-02-28T00:00:00.000Z");
    expect(addMonths(D("2028-01-31T00:00:00Z"), 1).toISOString()).toBe("2028-02-29T00:00:00.000Z");
    expect(addMonths(D("2026-12-20T00:00:00Z"), 12).toISOString()).toBe("2027-12-20T00:00:00.000Z");
  });
});

describe("subscription state", () => {
  const now = D("2026-06-10T12:00:00Z");
  it("is NONE without a payment", () => expect(subscriptionState(null, now)).toBe("NONE"));
  it("is ACTIVE until the end", () => expect(subscriptionState(D("2026-06-10T12:00:01Z"), now)).toBe("ACTIVE"));
  it("is GRACE for 7 days after the end, then LOCKED", () => {
    expect(subscriptionState(D("2026-06-10T12:00:00Z"), now)).toBe("GRACE");
    expect(subscriptionState(new Date(now.getTime() - (GRACE_DAYS * 86400000 - 1)), now)).toBe("GRACE");
    expect(subscriptionState(new Date(now.getTime() - GRACE_DAYS * 86400000), now)).toBe("LOCKED");
  });
});

describe("renewal", () => {
  const now = D("2026-06-10T00:00:00Z");
  const plan = planByCode("S1M")!;
  it("adds time after the current end when still running", () => {
    const { start, end } = nextPeriod(D("2026-06-20T00:00:00Z"), plan, now);
    expect(start.toISOString()).toBe("2026-06-20T00:00:00.000Z");
    expect(end.toISOString()).toBe("2026-07-20T00:00:00.000Z");
  });
  it("starts from now when ended or never paid", () => {
    expect(nextPeriod(D("2026-05-01T00:00:00Z"), plan, now).start).toEqual(now);
    expect(nextPeriod(null, plan, now).start).toEqual(now);
  });
  it("lets a new customer pick any plan", () => {
    for (const p of PLANS) expect(mayBuy(p, { planCode: null })).toBe(true);
  });
  it("after a purchase only the same pack can be renewed, monthly or yearly", () => {
    expect(mayBuy(planByCode("S5M")!, { planCode: "S5Y" })).toBe(true);
    expect(mayBuy(planByCode("S5Y")!, { planCode: "S5Y" })).toBe(true);
    expect(mayBuy(planByCode("S1M")!, { planCode: "S5Y" })).toBe(false);
    expect(mayBuy(planByCode("S5M")!, { planCode: "S1M" })).toBe(false);
  });
  it("a custom plan is renewed through support", () => {
    expect(mayBuy(planByCode("S5Y")!, { planCode: "CUSTOM" })).toBe(false);
  });
});

describe("razorpay signatures", () => {
  const secret = "s3cret";
  const sig = (m: string) => createHmac("sha256", secret).update(m).digest("hex");
  it("accepts a correct payment signature only", () => {
    expect(verifyPaymentSignature("order_1", "pay_1", sig("order_1|pay_1"), secret)).toBe(true);
    expect(verifyPaymentSignature("order_1", "pay_2", sig("order_1|pay_1"), secret)).toBe(false);
    expect(verifyPaymentSignature("order_2", "pay_1", sig("order_1|pay_1"), secret)).toBe(false);
    expect(verifyPaymentSignature("order_1", "pay_1", "", secret)).toBe(false);
    expect(verifyPaymentSignature("order_1", "pay_1", sig("order_1|pay_1"), "")).toBe(false);
    expect(verifyPaymentSignature("order_1", "pay_1", "abc", secret)).toBe(false);
  });
  it("accepts a correct webhook signature only", () => {
    const body = '{"event":"payment.captured"}';
    expect(verifyWebhookSignature(body, sig(body), secret)).toBe(true);
    expect(verifyWebhookSignature(body + " ", sig(body), secret)).toBe(false);
    expect(verifyWebhookSignature(body, sig(body), "other")).toBe(false);
    expect(verifyWebhookSignature("", "", secret)).toBe(false);
  });
});
