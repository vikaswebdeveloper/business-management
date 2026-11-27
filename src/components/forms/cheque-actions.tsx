"use client";

import { useTransition } from "react";
import { Check, X } from "lucide-react";
import { setChequeStatus } from "@/app/actions";
import { rowActionBounced, rowActionCleared } from "@/components/forms/row-action-style";

export function ChequeActions({ id, chequeNo }: { id: number; chequeNo: string }) {
  const [pending, start] = useTransition();
  return (
    <>
      <button
        type="button"
        aria-label="Mark cheque cleared"
        title="Cheque cleared"
        disabled={pending}
        className={rowActionCleared}
        onClick={() =>
          start(async () => {
            await setChequeStatus(id, "CLEARED");
          })
        }
      >
        <Check />
      </button>
      <button
        type="button"
        aria-label="Mark cheque bounced"
        title="Cheque bounced"
        disabled={pending}
        className={rowActionBounced}
        onClick={() => {
          if (
            !window.confirm(
              `Mark cheque ${chequeNo} as bounced? It will no longer count as paid, and the party's balance goes back up.`,
            )
          )
            return;
          start(async () => {
            await setChequeStatus(id, "BOUNCED");
          });
        }}
      >
        <X />
      </button>
    </>
  );
}
