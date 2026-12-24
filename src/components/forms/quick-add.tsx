"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FormError, TextField } from "@/components/forms/fields";
import { FancySelect, type FancyOption } from "@/components/forms/fancy-select";
import { PartyGstFields, RATE_OPTIONS } from "@/components/forms/gst-fields";
import { quickAddAllowed, quickAddItem, quickAddParty, type QuickItem, type QuickParty } from "@/app/quick-add-actions";

// Add a new product, client or supplier without leaving a sale, purchase or return. The dialogs are not <form>s:
// they sit inside the entry form, and a nested form would submit the entry.

export type { QuickItem, QuickParty };

/** Only owners and administrators add products and parties (same rule as Settings). */
export function useQuickAddAllowed(): boolean {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    let live = true;
    quickAddAllowed()
      .then((v) => live && setOk(v))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);
  return ok;
}

/** Every named field inside the element, as the browser would send it in a form. */
function collect(el: HTMLElement): FormData {
  const fd = new FormData();
  el.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>("input[name], select[name], textarea[name]").forEach((f) => {
    if (f instanceof HTMLInputElement && (f.type === "checkbox" || f.type === "radio") && !f.checked) return;
    fd.append(f.name, f.value);
  });
  return fd;
}

function QuickDialog({
  open,
  onOpenChange,
  title,
  description,
  save,
  children,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title: string;
  description: string;
  save: (fd: FormData) => Promise<string | null>;
  children: React.ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (!box.current || pending) return;
    setPending(true);
    setError(null);
    try {
      setError(await save(collect(box.current)));
    } catch {
      setError("Could not save. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) setError(null);
        onOpenChange(v);
      }}
    >
      <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-lg" data-quick-add>
        <DialogHeader className="px-4 pt-4 pb-3">
          <DialogTitle className="text-base">{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <div
          ref={box}
          className="grid max-h-[60vh] grid-cols-1 gap-4 overflow-y-auto px-4 pb-4 sm:grid-cols-2"
          onKeyDown={(e) => {
            // Enter saves this dialog, and must not reach the entry form behind it
            if (e.key === "Enter" && e.target instanceof HTMLInputElement) {
              e.preventDefault();
              e.stopPropagation();
              void submit();
            }
          }}
        >
          {children}
          <FormError message={error} />
        </div>
        <div className="flex justify-end gap-2 border-t bg-muted/50 px-4 py-3">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="button" onClick={() => void submit()} disabled={pending}>
            {pending ? "Saving…" : "Save and use"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ------------------------------------------------------------------ product

export function QuickAddItem({
  open,
  onOpenChange,
  onAdded,
  defaultName = "",
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onAdded: (item: QuickItem) => void;
  defaultName?: string;
}) {
  return (
    <QuickDialog
      open={open}
      onOpenChange={onOpenChange}
      title="New product"
      description="Saved to your price list and picked in this entry. More details can be added later in Settings."
      save={async (fd) => {
        const r = await quickAddItem(fd);
        if (!r.ok) return r.error;
        onAdded(r.record);
        onOpenChange(false);
        return null;
      }}
    >
      <TextField name="name" label="Product name" required full defaultValue={defaultName} autoFocus />
      <TextField name="unit" label="Unit" defaultValue="Pcs" />
      <TextField name="hsn" label="HSN / SAC code" inputMode="numeric" placeholder="e.g. 8539" />
      <TextField name="defaultRate" label="Selling price (₹)" type="number" step="0.01" inputMode="decimal" />
      <TextField name="purchaseRate" label="Purchase price (₹)" type="number" step="0.01" inputMode="decimal" />
      <Field label="GST rate" htmlFor="f-gstRate">
        <FancySelect name="gstRate" options={RATE_OPTIONS} defaultValue="18" />
      </Field>
      <label className="flex items-start gap-2 self-end pb-2 text-sm">
        <input type="checkbox" name="isService" className="mt-0.5 size-4 accent-[var(--primary)]" />
        <span>
          This is a service
          <span className="block text-xs text-muted-foreground">SAC code, no stock (for example freight or labour)</span>
        </span>
      </label>
    </QuickDialog>
  );
}

// ------------------------------------------------------------------ client or supplier

export function QuickAddParty({
  type,
  open,
  onOpenChange,
  onAdded,
}: {
  type: "CLIENT" | "SUPPLIER";
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onAdded: (party: QuickParty) => void;
}) {
  const word = type === "CLIENT" ? "client" : "supplier";
  return (
    <QuickDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`New ${word}`}
      description={`Saved to your ${word}s and picked in this entry.`}
      save={async (fd) => {
        const r = await quickAddParty(fd);
        if (!r.ok) return r.error;
        onAdded(r.record);
        onOpenChange(false);
        return null;
      }}
    >
      <input type="hidden" name="type" value={type} />
      <TextField name="name" label="Name" required full autoFocus />
      <TextField name="phone" label="Phone" inputMode="numeric" />
      <TextField name="city" label="City" />
      <PartyGstFields />
    </QuickDialog>
  );
}

/** Label used in the entry forms' party lists: the name with the city (clients) or state (suppliers). */
export function partyLabel(p: { name: string; city: string | null; state: string | null; type: string }): string {
  const place = p.type === "SUPPLIER" ? p.state : p.city;
  return place ? `${p.name} (${place})` : p.name;
}

/** The client or supplier select of an entry form, with "+ Add new client" for owners. */
export function PartyPicker({
  name = "partyId",
  type,
  options,
  defaultValue = "",
  placeholder,
  required,
}: {
  name?: string;
  type: "CLIENT" | "SUPPLIER";
  options: FancyOption[];
  defaultValue?: string;
  placeholder?: string;
  required?: boolean;
}) {
  const allowed = useQuickAddAllowed();
  const [added, setAdded] = useState<FancyOption[]>([]);
  const [value, setValue] = useState(defaultValue);
  const [open, setOpen] = useState(false);
  return (
    <>
      <FancySelect
        name={name}
        options={[...options, ...added]}
        value={value}
        onValueChange={setValue}
        placeholder={placeholder}
        required={required}
        addNew={allowed ? { label: type === "CLIENT" ? "+ Add new client" : "+ Add new supplier", onSelect: () => setOpen(true) } : undefined}
      />
      {allowed && (
        <QuickAddParty
          type={type}
          open={open}
          onOpenChange={setOpen}
          onAdded={(p) => {
            setAdded((a) => [...a, { value: String(p.id), label: partyLabel(p) }]);
            setValue(String(p.id));
          }}
        />
      )}
    </>
  );
}
