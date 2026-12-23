"use client";

import { useState, useTransition } from "react";
import { Ban } from "lucide-react";
import { cancelInvoice } from "@/app/cancel-actions";
import { rowActionDelete } from "@/components/forms/row-action-style";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

/** Owner-only button on a sale: cancels the invoice with a reason, keeping its number. */
export function CancelInvoiceButton({ id, invoiceNo, hasIrn }: { id: number; invoiceNo: string | null; hasIrn: boolean }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const label = invoiceNo ? `Cancel invoice ${invoiceNo}` : "Cancel this sale";
  return (
    <>
      <button type="button" aria-label="Cancel invoice" title="Cancel invoice" className={rowActionDelete} onClick={() => setOpen(true)} data-cancel-invoice>
        <Ban />
      </button>
      <Dialog
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (!o) setError("");
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{label}</DialogTitle>
            <DialogDescription>
              The invoice keeps its number and stays on record as cancelled. It no longer counts in sales, stock, the client&apos;s balance or GST returns. This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          {hasIrn && (
            <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-300">
              This invoice has an e-invoice IRN. Cancel it on the e-invoice portal too, within 24 hours of creating it.
            </p>
          )}
          <form
            className="grid gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              start(async () => {
                const res = await cancelInvoice(id, reason);
                if (res.ok) {
                  setOpen(false);
                  setReason("");
                } else setError(res.error ?? "Could not cancel");
              });
            }}
          >
            <div className="grid gap-1.5">
              <Label htmlFor={`cancel-reason-${id}`}>Reason</Label>
              <Textarea id={`cancel-reason-${id}`} value={reason} onChange={(e) => setReason(e.target.value)} rows={2} placeholder="For example: wrong client, duplicate bill, order cancelled" required maxLength={200} />
            </div>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Keep it
              </Button>
              <Button type="submit" variant="destructive" disabled={pending}>
                {pending ? "Cancelling…" : "Cancel invoice"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
