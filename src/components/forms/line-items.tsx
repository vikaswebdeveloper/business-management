"use client";

import { useRef, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FancySelect } from "@/components/forms/fancy-select";
import { lineAmount, money2, sumAmounts } from "@/lib/money";
import { taxBill, type GstScheme, type Taxability } from "@/lib/gst";
import { docContext, type DocParty, type DocSide } from "@/lib/gst-doc";
import { QuickAddItem, useQuickAddAllowed } from "@/components/forms/quick-add";

export type LineItemOption = {
  id: number;
  name: string;
  unit: string;
  defaultRate: number;
  active?: boolean;
  stock?: number;
  // GST from the item master
  hsn?: string | null;
  gstRate?: number;
  cessRate?: number;
  taxability?: string;
  rateIncludesTax?: boolean;
};

/** What the live tax summary needs. The server works the same figures out again when saving. */
export type LineTax = {
  side: DocSide;
  business: { scheme: GstScheme; state: string | null; roundOff: boolean };
  party: DocParty | null;
  placeOfSupply: string | null;
  reverseCharge?: boolean;
};
export type LineInit = { itemId: number | string; quantity: string; rate: string };

type Row = { key: number; itemId: string; quantity: string; rate: string };

export function LineItems({
  items: listedItems,
  initial,
  prefillRate = false,
  lockRate = true,
  checkStock = false,
  withFreight = false,
  defaultFreight = "",
  tax,
}: {
  items: LineItemOption[];
  initial?: LineInit[];
  prefillRate?: boolean;
  /** product prices are fixed: the rate comes from the price list and cannot be typed */
  lockRate?: boolean;
  /** warn when a quantity is more than what is in stock (needs `stock` on the items) */
  checkStock?: boolean;
  withFreight?: boolean;
  defaultFreight?: string;
  /** show HSN, GST % and the tax on the bill */
  tax?: LineTax;
}) {
  const [rows, setRows] = useState<Row[]>(() =>
    initial && initial.length
      ? initial.map((r, i) => ({ key: i, itemId: String(r.itemId), quantity: r.quantity, rate: r.rate }))
      : [{ key: 0, itemId: "", quantity: "", rate: "" }],
  );
  const seq = useRef(Math.max(1, initial?.length ?? 0));
  const [freight, setFreight] = useState(defaultFreight);
  // products added from this form ("+ Add new product"), on top of the price list
  const canAdd = useQuickAddAllowed();
  const [addedItems, setAddedItems] = useState<LineItemOption[]>([]);
  const [addingFor, setAddingFor] = useState<number | null>(null);
  const items = addedItems.length ? [...listedItems, ...addedItems] : listedItems;

  const unitOf = (id: string) => items.find((i) => String(i.id) === id)?.unit ?? "";
  const amounts = rows.map((r) => (r.itemId && r.quantity && r.rate !== "" ? lineAmount(r.quantity, r.rate) : "0.00"));
  const itemsTotal = sumAmounts(amounts);
  const freightNum = withFreight ? Number(freight) || 0 : 0;
  const total = sumAmounts([itemsTotal, String(freightNum)]);

  const itemOf = (id: string) => items.find((i) => String(i.id) === id);
  const ctx = tax ? docContext({ side: tax.side, business: tax.business, party: tax.party, placeOfSupply: tax.placeOfSupply, reverseCharge: tax.reverseCharge }) : null;
  const filled = rows.filter((r) => r.itemId && r.quantity && r.rate !== "");
  const bill =
    tax && ctx
      ? taxBill(
          filled.map((r) => {
            const it = itemOf(r.itemId);
            return {
              quantity: Number(r.quantity),
              rate: Number(r.rate),
              gstRate: it?.gstRate ?? 0,
              cessRate: it?.cessRate ?? 0,
              rateIncludesTax: it?.rateIncludesTax ?? false,
              taxability: (it?.taxability ?? "TAXABLE") as Taxability,
            };
          }),
          { ...ctx, roundOff: tax.business.roundOff },
        )
      : null;
  const showTax = !!bill && bill.chargesTax;
  // under reverse charge the supplier is owed only the taxable value; the tax goes to the government
  const owed = bill ? (tax?.reverseCharge && tax.side === "purchase" ? (tax.business.roundOff ? Math.round(bill.taxable) : bill.taxable) : bill.total) : 0;

  function update(key: number, patch: Partial<Row>) {
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }
  function pick(key: number, itemId: string) {
    const item = items.find((i) => String(i.id) === itemId);
    setRows((rs) =>
      rs.map((r) =>
        r.key === key
          ? { ...r, itemId, rate: item && (lockRate || (prefillRate && r.rate === "" && item.defaultRate > 0)) ? String(item.defaultRate) : r.rate }
          : r,
      ),
    );
  }

  function stockWarning(r: Row): string | null {
    const it = items.find((i) => String(i.id) === r.itemId);
    if (!it || it.stock === undefined || !r.quantity) return null;
    return Number(r.quantity) > it.stock ? `Only ${Math.max(it.stock, 0)} ${it.unit} in stock. Add the purchase entry or a stock adjustment first.` : null;
  }

  const options = items.map((i) => ({ value: String(i.id), label: i.name }));

  return (
    <div className="grid gap-3 sm:col-span-2">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium">
          Items<span className="text-primary">*</span>
        </span>
        <span className="text-xs text-muted-foreground">
          {rows.length} {rows.length === 1 ? "row" : "rows"}
        </span>
      </div>
      <div className="hidden grid-cols-[minmax(0,1fr)_7.5rem_7.5rem_7rem_2rem] gap-2 px-1 text-xs text-muted-foreground sm:grid">
        <span>Item</span>
        <span>Quantity</span>
        <span>Rate (₹)</span>
        <span className="text-right">Amount</span>
        <span />
      </div>
      <div className="grid gap-2">
        {rows.map((r, idx) => (
          <div
            key={r.key}
            data-line-row
            className="grid grid-cols-2 gap-2 rounded-xl border bg-muted/30 p-2.5 sm:grid-cols-[minmax(0,1fr)_7.5rem_7.5rem_7rem_2rem] sm:items-center sm:rounded-none sm:border-0 sm:bg-transparent sm:p-0"
          >
            <FancySelect
              name="line_itemId"
              className="col-span-2 sm:col-span-1"
              options={options}
              value={r.itemId}
              onValueChange={(v) => pick(r.key, v)}
              placeholder="Choose item…"
              ariaLabel={`Item ${idx + 1}`}
              addNew={canAdd ? { label: "+ Add new product", onSelect: () => setAddingFor(r.key) } : undefined}
            />
            {tax && r.itemId && (
              <p data-line-gst className="col-span-2 -mt-1 text-[11px] text-muted-foreground sm:col-span-5 sm:order-last">
                {itemOf(r.itemId)?.hsn ? `HSN ${itemOf(r.itemId)?.hsn}` : "No HSN code"}
                {showTax ? ` · GST ${(itemOf(r.itemId)?.taxability ?? "TAXABLE") === "TAXABLE" ? `${itemOf(r.itemId)?.gstRate ?? 0}%` : (itemOf(r.itemId)?.taxability ?? "").toLowerCase().replace("_", "-")}` : ""}
                {showTax && itemOf(r.itemId)?.rateIncludesTax ? " (price includes GST)" : ""}
              </p>
            )}
            <div className="relative">
              <Input
                name="line_quantity"
                type="number"
                step="any"
                min="0"
                inputMode="decimal"
                placeholder="Qty"
                aria-label={`Quantity ${idx + 1}`}
                value={r.quantity}
                onChange={(e) => update(r.key, { quantity: e.target.value })}
                className="pr-10"
              />
              {r.itemId && (
                <span className="pointer-events-none absolute inset-y-0 right-2 grid items-center text-xs text-muted-foreground">
                  {unitOf(r.itemId)}
                </span>
              )}
            </div>
            <Input
              name="line_rate"
              type="number"
              step="0.01"
              min="0"
              inputMode="decimal"
              placeholder="Rate"
              aria-label={`Rate ${idx + 1}`}
              value={r.rate}
              readOnly={lockRate}
              tabIndex={lockRate ? -1 : undefined}
              title={lockRate ? "Fixed price from the price list" : undefined}
              onChange={(e) => update(r.key, { rate: e.target.value })}
              className={lockRate ? "bg-muted/50 text-muted-foreground" : undefined}
            />
            {checkStock && stockWarning(r) && (
              <p role="status" className="col-span-2 text-xs text-amber-600 sm:col-span-5 dark:text-amber-400">
                {stockWarning(r)}
              </p>
            )}
            <div className="col-span-2 flex items-center justify-between text-sm tabular-nums sm:col-span-1 sm:justify-end">
              <span className="text-xs text-muted-foreground sm:hidden">Amount:</span>
              <span className="font-medium" data-line-amount>
                {money2(amounts[idx])}
              </span>
            </div>
            <button
              type="button"
              aria-label={`Remove row ${idx + 1}`}
              disabled={rows.length === 1}
              onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}
              className="col-span-2 inline-flex size-8 cursor-pointer items-center justify-center justify-self-end rounded-md text-muted-foreground outline-none transition-colors hover:bg-destructive/10 hover:text-destructive focus-visible:ring-2 focus-visible:ring-ring/60 disabled:opacity-40 sm:col-span-1"
            >
              <Trash2 className="size-4" />
            </button>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <Button
          type="button"
          variant="outline"
          onClick={() => setRows((rs) => [...rs, { key: seq.current++, itemId: "", quantity: "", rate: "" }])}
        >
          <Plus className="size-4" />
          Add item
        </Button>
        <div className="min-w-56 rounded-xl bg-secondary/60 px-4 py-2.5 text-sm" data-tax-summary={showTax ? (bill?.interState ? "igst" : "cgst") : "none"}>
          {showTax && bill ? (
            <>
              <div className="flex justify-between gap-6">
                <span className="text-muted-foreground">Taxable value</span>
                <span className="tabular-nums" data-taxable>{money2(bill.taxable)}</span>
              </div>
              {bill.interState ? (
                <div className="flex justify-between gap-6">
                  <span className="text-muted-foreground">IGST</span>
                  <span className="tabular-nums" data-igst>{money2(bill.igst)}</span>
                </div>
              ) : (
                <>
                  <div className="flex justify-between gap-6">
                    <span className="text-muted-foreground">CGST</span>
                    <span className="tabular-nums" data-cgst>{money2(bill.cgst)}</span>
                  </div>
                  <div className="flex justify-between gap-6">
                    <span className="text-muted-foreground">SGST</span>
                    <span className="tabular-nums" data-sgst>{money2(bill.sgst)}</span>
                  </div>
                </>
              )}
              {bill.cess > 0 && (
                <div className="flex justify-between gap-6">
                  <span className="text-muted-foreground">Cess</span>
                  <span className="tabular-nums">{money2(bill.cess)}</span>
                </div>
              )}
              {tax?.reverseCharge && tax.side === "purchase" && (
                <p className="text-xs text-muted-foreground">Reverse charge: you pay this tax to the government.</p>
              )}
              {bill.roundOff !== 0 && !(tax?.reverseCharge && tax.side === "purchase") && (
                <div className="flex justify-between gap-6">
                  <span className="text-muted-foreground">Round off</span>
                  <span className="tabular-nums">{money2(bill.roundOff)}</span>
                </div>
              )}
            </>
          ) : (
            <div className="flex justify-between gap-6">
              <span className="text-muted-foreground">Items</span>
              <span className="tabular-nums">{money2(bill ? bill.taxable : itemsTotal)}</span>
            </div>
          )}
          {withFreight && (
            <div className="flex justify-between gap-6">
              <span className="text-muted-foreground">Freight</span>
              <span className="tabular-nums">{money2(freightNum)}</span>
            </div>
          )}
          <div className="mt-1 flex justify-between gap-6 border-t pt-1 font-semibold">
            <span>Total</span>
            <span className="text-primary tabular-nums" data-total>
              {money2(bill ? owed + freightNum : withFreight ? total : itemsTotal)}
            </span>
          </div>
        </div>
      </div>
      {withFreight && (
        <div className="grid max-w-xs gap-1.5">
          <label htmlFor="f-freight" className="text-sm font-medium">
            Freight (₹)
          </label>
          <Input
            id="f-freight"
            name="freight"
            type="number"
            step="0.01"
            min="0"
            inputMode="decimal"
            value={freight}
            onChange={(e) => setFreight(e.target.value)}
            placeholder="0"
          />
        </div>
      )}
      {canAdd && (
        <QuickAddItem
          open={addingFor !== null}
          onOpenChange={(v) => !v && setAddingFor(null)}
          onAdded={(it) => {
            const buying = tax?.side === "purchase";
            const option: LineItemOption = { ...it, defaultRate: buying ? it.purchaseRate : it.defaultRate, stock: checkStock ? 0 : undefined };
            setAddedItems((a) => [...a, option]);
            const key = addingFor;
            setRows((rs) => rs.map((r) => (r.key === key ? { ...r, itemId: String(it.id), rate: option.defaultRate > 0 || lockRate ? String(option.defaultRate) : r.rate } : r)));
          }}
        />
      )}
    </div>
  );
}
