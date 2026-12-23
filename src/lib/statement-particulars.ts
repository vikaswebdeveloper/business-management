import type { StatementEntry } from "@/lib/queries";

// Short "Particulars" for account statements: the bill number and the HSN codes of its goods
// ("CH-10001 · HSN 8539, 7408") instead of every item with quantity and rate. Pure, so it is unit tested.

/** For one bill or return: each line's HSN (the line's own, else the item's), or the item name when it has none. */
export type DocGoods = { hsn: string | null; itemHsn: string | null; itemName: string }[];

export function goodsCodes(lines: DocGoods): string {
  const codes: string[] = [];
  const names: string[] = [];
  for (const l of lines) {
    const code = (l.hsn || l.itemHsn || "").trim();
    if (code) {
      if (!codes.includes(code)) codes.push(code);
    } else if (!names.includes(l.itemName)) names.push(l.itemName);
  }
  return [codes.length ? `HSN ${codes.join(", ")}` : "", ...names].filter(Boolean).join(", ");
}

/** The short text of a statement line. `goods` maps "b<id>" / "r<id>" (bill / return ids) to their goods. */
export function shortParticulars(e: Pick<StatementEntry, "key" | "kind" | "ref" | "details">, goods: Map<string, DocGoods>): string {
  if (e.kind === "BILL" || e.kind === "RETURN") {
    const lines = goods.get(e.key);
    const codes = lines ? goodsCodes(lines) : "";
    const freight = e.details.match(/\+ freight ([\d.]+)/)?.[1];
    const parts = [e.ref || (e.kind === "BILL" ? "Bill" : ""), e.kind === "RETURN" ? "Goods returned" : "", codes, freight ? `freight ${freight}` : ""];
    return parts.filter(Boolean).join(" · ") || e.details;
  }
  if (e.kind === "PAYMENT" || e.kind === "BOUNCED") {
    // the reference is already inside the details: show it once
    const text = e.ref && e.details.includes(e.ref) ? e.details : [e.ref, e.details].filter(Boolean).join(" · ");
    // drop the payment term ("Partial / credit", "Daily" ...): mode, reference and cheque status are enough
    const parts = text.split(" · ").filter((p, i) => i === 0 || /cheque|^UTR|\d{4,}|bounced|not cleared/i.test(p));
    // "Cheque · cheque 619731 (Bank)": the mode says the same as the next part
    if (parts.length > 1 && parts[0].toLowerCase() === "cheque" && parts[1].toLowerCase().startsWith("cheque")) parts.shift();
    return parts.join(" · ");
  }
  return e.details;
}
