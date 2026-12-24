import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { passwordProblem } from "@/lib/password-policy";
import { afterFailure, isLockedState, IP_MAX_FAILS, LOCK_MS, USER_MAX_FAILS } from "@/lib/rate-limit";
import { DUMMY_HASH, hashPassword, newToken, sha256, verifyPassword } from "@/lib/password";
import { safeNext } from "@/lib/safe-redirect";
import { InputError, cleanText, dateOf, decimal, intId, oneOf, parseLines, str } from "@/lib/validate";
import { addSheet, newWorkbook } from "@/lib/excel";

function form(entries: [string, string][]): FormData {
  const fd = new FormData();
  for (const [k, v] of entries) fd.append(k, v);
  return fd;
}

describe("password policy", () => {
  it("rejects short, simple and common passwords", () => {
    expect(passwordProblem("short1")).toMatch(/at least 10/);
    expect(passwordProblem("onlyletterspassword")).toMatch(/letters and numbers/);
    expect(passwordProblem("12345678901234")).toMatch(/letters and numbers/);
    expect(passwordProblem("Password123")).toMatch(/too common/);
    expect(passwordProblem("Blue-Truck-2026")).toBeNull();
    expect(passwordProblem("password123")).toMatch(/too common/);
    expect(passwordProblem("x".repeat(129) + "1")).toMatch(/too long/);
  });
  it("rejects a password that contains the username", () => {
    expect(passwordProblem("manish-secret1", "manish")).toMatch(/username/);
    expect(passwordProblem("a-very-strong-pass9", "manish")).toBeNull();
  });
  it("accepts the seeded demo passwords", () => {
    expect(passwordProblem("owner@1234", "owner")).toMatch(/username/);
    expect(passwordProblem("staff@1234x")).toBeNull();
  });
});

describe("login throttling", () => {
  const now = new Date("2026-01-01T10:00:00Z");
  it("locks after the maximum number of failures", () => {
    let s = afterFailure(null, USER_MAX_FAILS, now);
    for (let i = 1; i < USER_MAX_FAILS - 1; i++) s = afterFailure(s, USER_MAX_FAILS, now);
    expect(isLockedState(s, now)).toBe(false);
    s = afterFailure(s, USER_MAX_FAILS, now);
    expect(isLockedState(s, now)).toBe(true);
    expect(s.lockedUntil!.getTime() - now.getTime()).toBe(LOCK_MS);
  });
  it("unlocks after 15 minutes and starts counting again", () => {
    const locked = { count: USER_MAX_FAILS, lockedUntil: new Date(now.getTime() + LOCK_MS) };
    const later = new Date(now.getTime() + LOCK_MS + 1000);
    expect(isLockedState(locked, later)).toBe(false);
    expect(afterFailure(locked, USER_MAX_FAILS, later).count).toBe(1);
  });
  it("the per-address limit is higher than the per-user limit", () => {
    expect(IP_MAX_FAILS).toBeGreaterThan(USER_MAX_FAILS);
  });
});

describe("password hashing", () => {
  it("verifies the right password and rejects wrong ones", async () => {
    const h = await hashPassword("correct horse 42");
    expect(h.startsWith("scrypt$")).toBe(true);
    expect(await verifyPassword("correct horse 42", h)).toBe(true);
    expect(await verifyPassword("wrong horse 42", h)).toBe(false);
  });
  it("uses a different salt every time", async () => {
    expect(await hashPassword("same password 1")).not.toBe(await hashPassword("same password 1"));
  });
  it("never accepts malformed hashes, and the dummy hash never matches", async () => {
    expect(await verifyPassword("x", "")).toBe(false);
    expect(await verifyPassword("x", "plain-text")).toBe(false);
    expect(await verifyPassword("x", "scrypt$1$2$3$4")).toBe(false);
    expect(await verifyPassword("anything", DUMMY_HASH)).toBe(false);
  });
  it("session tokens are long, random and hashed for storage", () => {
    const a = newToken();
    expect(a.length).toBeGreaterThanOrEqual(43);
    expect(a).not.toBe(newToken());
    expect(sha256(a)).toHaveLength(64);
    expect(sha256(a)).not.toContain(a);
  });
});

describe("safe redirect after login", () => {
  it("allows local paths", () => {
    expect(safeNext("/outgoing?status=PENDING")).toBe("/outgoing?status=PENDING");
    expect(safeNext("/")).toBe("/");
  });
  it("blocks every way of leaving the site", () => {
    for (const bad of ["//evil.com", "https://evil.com", "http://evil.com", "/\\evil.com", "javascript:alert(1)", "evil.com", "/ok\nSet-Cookie: x=1", ""]) {
      expect(safeNext(bad), bad).toBeNull();
    }
    expect(safeNext(null)).toBeNull();
    expect(safeNext("/" + "a".repeat(600))).toBeNull();
  });
});

describe("input validation", () => {
  it("strips control characters and trims", () => {
    expect(cleanText("  hi\u0000 there\u0007 ")).toBe("hi there");
    expect(str(form([["name", "  Ravi\u0000  "]]), "name", true)).toBe("Ravi");
  });
  it("limits text length", () => {
    expect(() => str(form([["name", "a".repeat(501)]]), "name")).toThrow(InputError);
    expect(() => str(form([["note", "a".repeat(1001)]]), "note")).toThrow(InputError);
    expect(str(form([["note", "a".repeat(1000)]]), "note")).toHaveLength(1000);
  });
  it("requires required text", () => {
    expect(() => str(form([]), "name", true)).toThrow("Name is required");
  });
  it("checks amounts", () => {
    expect(decimal(form([["amount", "12.5"]]), "amount", true)).toBe("12.5");
    for (const bad of ["-1", "abc", "1e400", "NaN", "Infinity", "1000000000"]) {
      expect(() => decimal(form([["amount", bad]]), "amount", true), bad).toThrow(InputError);
    }
    expect(() => decimal(form([["amount", "0"]]), "amount", true)).toThrow("more than 0");
  });
  it("checks ids", () => {
    expect(intId(form([["partyId", "12"]]), "partyId", true)).toBe(12);
    for (const bad of ["12abc", "-3", "1.5", "99999999999", "1 OR 1=1", "0x10"]) {
      expect(() => intId(form([["partyId", bad]]), "partyId"), bad).toThrow(InputError);
    }
  });
  it("only accepts allowed choices", () => {
    expect(oneOf(form([["dir", "OUT"]]), "dir", ["IN", "OUT"] as const, "IN")).toBe("OUT");
    expect(oneOf(form([["dir", "DROP TABLE"]]), "dir", ["IN", "OUT"] as const, "IN")).toBe("IN");
  });
  it("checks dates", () => {
    expect(dateOf(form([["date", "2026-02-28"]])).toISOString()).toContain("2026-02-28");
    for (const bad of ["2026-02-30", "2026-13-01", "26-01-01", "", "1999-12-31", "2101-01-01", "2026-01-01; DROP"]) {
      expect(() => dateOf(form([["date", bad]])), bad).toThrow("Date is invalid");
    }
  });
  it("checks item lines", () => {
    const ok = parseLines(form([["line_itemId", "3"], ["line_quantity", "10"], ["line_rate", "42.10"]]));
    expect(ok).toEqual([{ itemId: 3, quantity: "10", rate: "42.10", amount: "421.00", discountPct: "0" }]);
    const disc = parseLines(form([["line_itemId", "3"], ["line_quantity", "10"], ["line_rate", "100"], ["line_discount", "12.5"]]));
    expect(disc[0]).toMatchObject({ discountPct: "12.5", amount: "875.00" });
    expect(() => parseLines(form([["line_itemId", "3"], ["line_quantity", "1"], ["line_rate", "5"], ["line_discount", "101"]]))).toThrow("discount must be between 0 and 100%");
    expect(() => parseLines(form([]))).toThrow("Add at least one item");
    expect(() => parseLines(form([["line_itemId", "3"], ["line_quantity", "0"], ["line_rate", "5"]]))).toThrow("Row 1: quantity must be more than 0");
    expect(() => parseLines(form([["line_itemId", ""], ["line_quantity", "1"], ["line_rate", "5"]]))).toThrow("Row 1: choose an item");
    expect(() => parseLines(form([["line_itemId", "3 OR 1=1"], ["line_quantity", "1"], ["line_rate", "5"]]))).toThrow("choose an item");
    expect(() => parseLines(form([["line_itemId", "3"], ["line_quantity", "99999999"], ["line_rate", "5"]]))).toThrow("too large");
    expect(() => parseLines(form([["line_itemId", "3"], ["line_quantity", "1"], ["line_rate", "-5"]]))).toThrow("rate");
  });
  it("limits the number of rows", () => {
    const fd = new FormData();
    for (let i = 0; i < 51; i++) {
      fd.append("line_itemId", "1");
      fd.append("line_quantity", "1");
      fd.append("line_rate", "1");
    }
    expect(() => parseLines(fd)).toThrow("Too many rows");
  });
  it("ignores completely empty rows", () => {
    const fd = form([
      ["line_itemId", ""], ["line_quantity", ""], ["line_rate", ""],
      ["line_itemId", "2"], ["line_quantity", "1"], ["line_rate", "9"],
    ]);
    expect(parseLines(fd)).toHaveLength(1);
  });
});

describe("Excel export safety", () => {
  it("keeps text that looks like a formula as text", async () => {
    const wb = newWorkbook();
    const ws = addSheet(wb, "T", [{ header: "A" }], [["=HYPERLINK(\"http://evil\")"], ["+1+1"], ["-2+3"], ["@SUM(1)"], ["normal"]]);
    const cells = [1, 2, 3, 4, 5].map((n) => ws.getCell(n + 1, 1).value);
    expect(cells.slice(0, 4).every((v) => typeof v === "string" && v.startsWith("'"))).toBe(true);
    expect(cells[4]).toBe("normal");
    const buf = await wb.xlsx.writeBuffer();
    const back = new ExcelJS.Workbook();
    await back.xlsx.load(buf as ArrayBuffer);
    const v = back.getWorksheet("T")!.getCell(2, 1).value;
    expect(typeof v).toBe("string");
  });
  it("numbers stay numbers", () => {
    const wb = newWorkbook();
    const ws = addSheet(wb, "T", [{ header: "A", type: "money" }], [[-5]]);
    expect(ws.getCell(2, 1).value).toBe(-5);
  });
});
