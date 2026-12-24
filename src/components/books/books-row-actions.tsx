"use client";

import { useTransition } from "react";
import { Trash2 } from "lucide-react";
import { deleteJournal, deleteLedgerAccount, toggleLedgerAccount } from "@/app/books-actions";
import { rowActionDelete } from "@/components/forms/row-action-style";

export function DeleteBooksButton({ kind, id }: { kind: "journal" | "account"; id: number }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      aria-label="Delete"
      title="Delete"
      disabled={pending}
      className={rowActionDelete}
      onClick={() => {
        if (!window.confirm(kind === "journal" ? "Delete this voucher? This cannot be undone." : "Delete this account? This cannot be undone.")) return;
        start(async () => {
          const res = kind === "journal" ? await deleteJournal(id) : await deleteLedgerAccount(id);
          if (!res.ok) window.alert(res.error ?? "Could not delete");
        });
      }}
    >
      <Trash2 />
    </button>
  );
}

export function ToggleAccountButton({ id, active }: { id: number; active: boolean }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const res = await toggleLedgerAccount(id);
          if (!res.ok) window.alert(res.error ?? "Could not change");
        })
      }
      className="inline-flex h-7 cursor-pointer items-center rounded-md px-2 text-xs text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 disabled:opacity-50"
    >
      {active ? "Deactivate" : "Activate"}
    </button>
  );
}
