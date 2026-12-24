import { describe, expect, it } from "vitest";
import { gstinCheckDigit } from "@/lib/gst";
import { branchDocPrefix, checkBranch, cleanPrefix, defaultPrefix, gstinOptions, gstinWhere, parseGstinSel, sellerOf } from "@/lib/branches";

const gstin = (state: string, pan = "AAAPL1234C", entity = "1") => {
  const first14 = `${state}${pan}${entity}Z`;
  return first14 + gstinCheckDigit(first14);
};
const MAIN = gstin("24");

describe("checkBranch", () => {
  const others = { mainGstin: MAIN, mainPrefix: "INV", branches: [] as { id: number; gstin: string; invoicePrefix: string | null }[] };

  it("accepts a valid GSTIN, takes the state from it and gives a default prefix", () => {
    const r = checkBranch({ name: "Mumbai", gstin: gstin("27").toLowerCase() }, others);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.stateCode).toBe("27");
      expect(r.value.gstin).toBe(gstin("27"));
      expect(r.value.invoicePrefix).toBe("B27");
    }
  });

  it("refuses a bad check digit, the main GSTIN and a GSTIN already added", () => {
    const good = gstin("27");
    const wrong = good.slice(0, 14) + (good.endsWith("0") ? "1" : "0");
    expect(checkBranch({ name: "X", gstin: wrong }, others).ok).toBe(false);
    expect(checkBranch({ name: "X", gstin: MAIN }, others).ok).toBe(false);
    const withOne = { ...others, branches: [{ id: 5, gstin: gstin("27"), invoicePrefix: "MUM" }] };
    expect(checkBranch({ name: "Y", gstin: gstin("27") }, withOne).ok).toBe(false);
    // editing the same branch keeps its own GSTIN
    expect(checkBranch({ name: "Y", gstin: gstin("27"), invoicePrefix: "MUM" }, { ...withOne, id: 5 }).ok).toBe(true);
  });

  it("needs a prefix different from the main series, the other branches, CN and DN", () => {
    const withOne = { ...others, branches: [{ id: 5, gstin: gstin("27"), invoicePrefix: "MUM" }] };
    expect(checkBranch({ name: "A", gstin: gstin("29"), invoicePrefix: "inv" }, withOne).ok).toBe(false);
    expect(checkBranch({ name: "A", gstin: gstin("29"), invoicePrefix: "MUM" }, withOne).ok).toBe(false);
    expect(checkBranch({ name: "A", gstin: gstin("29"), invoicePrefix: "CN" }, withOne).ok).toBe(false);
    expect(checkBranch({ name: "A", gstin: gstin("29"), invoicePrefix: "BLR" }, withOne).ok).toBe(true);
  });

  it("checks the name and PIN code", () => {
    expect(checkBranch({ name: " ", gstin: gstin("27") }, others).ok).toBe(false);
    expect(checkBranch({ name: "A", gstin: gstin("27"), pincode: "4000" }, others).ok).toBe(false);
    expect(checkBranch({ name: "A", gstin: gstin("27"), pincode: "400001" }, others).ok).toBe(true);
  });
});

describe("prefixes and filters", () => {
  it("cleans prefixes and picks a free default", () => {
    expect(cleanPrefix("mum branch!")).toBe("MUMBRA");
    expect(defaultPrefix("27", ["B27"])).toBe("B272");
  });

  it("gives each branch its own invoice, credit note and debit note series", () => {
    const b = { id: 3, invoicePrefix: "MUMBAI", stateCode: "27" };
    expect(branchDocPrefix("invoice", b)).toBe("MUMBAI");
    expect(branchDocPrefix("credit", b)).toBe("MUMBAC");
    expect(branchDocPrefix("debit", b)).toBe("MUMBAD");
    expect(branchDocPrefix("invoice", { id: 4, invoicePrefix: null, stateCode: "29" })).toBe("B29");
  });

  it("filters entries per GSTIN", () => {
    expect(gstinWhere("main")).toEqual({ branchId: null });
    expect(gstinWhere(7)).toEqual({ branchId: 7 });
    expect(gstinWhere("all")).toEqual({});
    expect(parseGstinSel("7")).toBe(7);
    expect(parseGstinSel("x")).toBe("main");
    expect(parseGstinSel("all")).toBe("main");
    expect(parseGstinSel("all", true)).toBe("all");
    expect(parseGstinSel("0")).toBe("main");
  });

  it("lists the main GSTIN first and only active branches", () => {
    const o = gstinOptions(MAIN, [
      { id: 1, name: "Mumbai", gstin: gstin("27"), active: true },
      { id: 2, name: "Old", gstin: gstin("29"), active: false },
    ]);
    expect(o.map((x) => x.value)).toEqual(["main", "1"]);
  });

  it("prints the branch as the seller", () => {
    const biz = { name: "Laxmi", gstin: MAIN, gstState: "24", address: "Surat" };
    expect(sellerOf(biz, null).gstin).toBe(MAIN);
    const s = sellerOf(biz, { name: "Mumbai", gstin: gstin("27"), stateCode: "27", address: "Andheri", city: "Mumbai", pincode: "400053" });
    expect(s).toMatchObject({ gstin: gstin("27"), gstState: "27", address: "Andheri, Mumbai, 400053", branchName: "Mumbai", name: "Laxmi" });
  });
});
