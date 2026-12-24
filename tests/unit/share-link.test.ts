import { describe, expect, it } from "vitest";
import { invoiceShareText, shareSecret, signShareToken, verifyShareToken } from "@/lib/share-link";
import { reminderText } from "@/lib/whatsapp";

const SECRET = "test-secret";

describe("invoice share links", () => {
  it("a signed token gives back its business and sale", () => {
    const t = signShareToken(7, 1234, SECRET);
    expect(t).toMatch(/^7-1234-[A-Za-z0-9_-]{43}$/);
    expect(verifyShareToken(t, SECRET)).toEqual({ businessId: 7, outgoingId: 1234 });
  });

  it("changing the ids, the signature or the secret is refused", () => {
    const t = signShareToken(7, 1234, SECRET);
    const sig = t.split("-").slice(2).join("-");
    expect(verifyShareToken(`7-1235-${sig}`, SECRET)).toBeNull();
    expect(verifyShareToken(`8-1234-${sig}`, SECRET)).toBeNull();
    const flipped = sig[0] === "A" ? `B${sig.slice(1)}` : `A${sig.slice(1)}`;
    expect(verifyShareToken(`7-1234-${flipped}`, SECRET)).toBeNull();
    expect(verifyShareToken(t, "another-secret")).toBeNull();
  });

  it("malformed tokens are refused", () => {
    for (const bad of ["", "7-1234", "0-1-xxx", "7-1234-short", "a-b-c", `7-1234-${"x".repeat(44)}`, "../etc/passwd"]) expect(verifyShareToken(bad, SECRET)).toBeNull();
  });

  it("the secret comes from SHARE_SECRET, else is derived from another server secret, never copied", () => {
    expect(shareSecret({ SHARE_SECRET: "abc" })).toBe("abc");
    const derived = shareSecret({ CRON_SECRET: "cron-value" });
    expect(derived).not.toContain("cron-value");
    expect(derived).toBe(shareSecret({ CRON_SECRET: "cron-value" }));
    expect(derived).not.toBe(shareSecret({ CRON_SECRET: "other" }));
  });

  it("the message names the invoice, the amount, the due date and the link", () => {
    const t = invoiceShareText({ partyName: "Patel", businessName: "Shree Laxmi", invoiceNo: "INV/26-27/0001", date: "05 Nov 2026", amount: "₹1,449", dueDate: "05 Dec 2026", link: "https://x.in/i/abc" });
    expect(t).toContain("INV/26-27/0001");
    expect(t).toContain("₹1,449");
    expect(t).toContain("due by 05 Dec 2026");
    expect(t).toContain("https://x.in/i/abc");
    expect(invoiceShareText({ partyName: "P", businessName: "B", invoiceNo: "1", date: "d", amount: "a", link: "" })).not.toContain("View or download");
  });
});

describe("payment reminders", () => {
  const tpl = "Namaste {name} ji, {amount} is pending with {business} as on {date}. Thank you!";
  const vars = { name: "Patel", amount: "₹500", business: "Shree Laxmi", date: "24 Dec 2026" };

  it("adds the oldest unpaid bill before the thanks", () => {
    expect(reminderText(tpl, { ...vars, oldest: "01 Oct 2026" })).toBe(
      "Namaste Patel ji, ₹500 is pending with Shree Laxmi as on 24 Dec 2026. The oldest unpaid bill is dated 01 Oct 2026. Thank you!",
    );
  });

  it("uses {oldest} where the template asks for it, and adds nothing without a date", () => {
    expect(reminderText("Due since {oldest}", { ...vars, oldest: "01 Oct 2026" })).toBe("Due since 01 Oct 2026");
    expect(reminderText(tpl, vars)).toBe("Namaste Patel ji, ₹500 is pending with Shree Laxmi as on 24 Dec 2026. Thank you!");
  });
});
