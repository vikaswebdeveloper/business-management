import { describe, expect, it } from "vitest";
import {
  COPY_LABELS,
  IMAGE_LIMITS,
  checkImage,
  cleanMultiline,
  isImageDataUrl,
  isValidUpiId,
  parseCopies,
  parsePaper,
  sniffImage,
  toDataUrl,
  upiLink,
} from "@/lib/print-options";

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16]);
const WEBP = new Uint8Array([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50]);
const GIF = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 1, 0, 1, 0]);
// an SVG can carry script: it is text, so it never passes as an image
const SVG = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');

describe("image checks", () => {
  it("knows PNG, JPEG and WebP by their first bytes", () => {
    expect(sniffImage(PNG)).toBe("image/png");
    expect(sniffImage(JPEG)).toBe("image/jpeg");
    expect(sniffImage(WEBP)).toBe("image/webp");
  });

  it("refuses other files, whatever their name says", () => {
    expect(sniffImage(GIF)).toBeNull();
    expect(sniffImage(SVG)).toBeNull();
    expect(sniffImage(new Uint8Array([0x89, 0x50]))).toBeNull();
    const r = checkImage(SVG, IMAGE_LIMITS.logo, "Logo");
    expect(r).toEqual({ ok: false, error: "Logo must be a PNG, JPEG or WebP image" });
  });

  it("refuses empty and oversized files", () => {
    expect(checkImage(new Uint8Array(), IMAGE_LIMITS.logo, "Logo")).toEqual({ ok: false, error: "Logo: choose a file" });
    const big = new Uint8Array(IMAGE_LIMITS.signature + 1);
    big.set(PNG);
    expect(checkImage(big, IMAGE_LIMITS.signature, "Signature")).toEqual({ ok: false, error: "Signature is too large (max 100 KB)" });
    // the same file fits the bigger logo limit
    expect(checkImage(big, IMAGE_LIMITS.logo, "Logo")).toEqual({ ok: true, type: "image/png" });
  });

  it("makes a data URL that the print pages accept, and nothing else", () => {
    const url = toDataUrl(PNG, "image/png");
    expect(url.startsWith("data:image/png;base64,")).toBe(true);
    expect(isImageDataUrl(url)).toBe(true);
    expect(isImageDataUrl("data:image/svg+xml;base64,PHN2Zz4=")).toBe(false);
    expect(isImageDataUrl("https://example.com/logo.png")).toBe(false);
    expect(isImageDataUrl('data:image/png;base64,AAAA" onerror="x')).toBe(false);
    expect(isImageDataUrl(null)).toBe(false);
  });

  it("encodes large files without running out of stack", () => {
    const b = new Uint8Array(150 * 1024);
    b.set(JPEG);
    const url = toDataUrl(b, "image/jpeg");
    expect(atob(url.split(",")[1]).length).toBe(b.length);
  });
});

describe("paper and copies", () => {
  it("takes the paper from the link, else the saved default, else A4", () => {
    expect(parsePaper("thermal", "a4")).toBe("thermal");
    expect(parsePaper(undefined, "a5")).toBe("a5");
    expect(parsePaper("letter", "nonsense")).toBe("a4");
  });

  it("prints one to three copies, labelled as rule 48 asks", () => {
    expect(parseCopies("3")).toBe(3);
    expect(parseCopies("7")).toBe(1);
    expect(parseCopies(undefined)).toBe(1);
    expect(COPY_LABELS.slice(0, 3)).toEqual(["Original for recipient", "Duplicate for transporter", "Triplicate for supplier"]);
  });
});

describe("UPI", () => {
  it("accepts name@bank only", () => {
    expect(isValidUpiId("laxmi.trading@okhdfcbank")).toBe(true);
    expect(isValidUpiId("9876543210@ybl")).toBe(true);
    expect(isValidUpiId("laxmi trading@ok")).toBe(false);
    expect(isValidUpiId("no-at-sign")).toBe(false);
    expect(isValidUpiId("a@1bank")).toBe(false);
  });

  it("builds a pay link with the amount and invoice number", () => {
    expect(upiLink({ id: "shop@okaxis", name: "Shree Laxmi & Co", amount: 1449, note: "INV/26-27/0001" })).toBe(
      "upi://pay?pa=shop%40okaxis&pn=Shree%20Laxmi%20%26%20Co&am=1449.00&cu=INR&tn=INV%2F26-27%2F0001",
    );
    expect(upiLink({ id: "shop@okaxis" })).toBe("upi://pay?pa=shop%40okaxis&cu=INR");
  });
});

describe("terms text", () => {
  it("keeps line breaks, drops control characters and limits the length", () => {
    expect(cleanMultiline("1. Goods once sold\r\n2. Subject to Surat\u0007 jurisdiction  \n\n\n\n3. E&OE", 1000)).toBe(
      "1. Goods once sold\n2. Subject to Surat jurisdiction\n\n3. E&OE",
    );
    expect(cleanMultiline("x".repeat(1200), 1000)).toHaveLength(1000);
    expect(cleanMultiline(42, 10)).toBe("");
  });
});
