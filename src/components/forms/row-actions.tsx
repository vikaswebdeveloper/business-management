"use client";

import Link from "next/link";
import { useTransition } from "react";
import { Pencil, Printer, Trash2 } from "lucide-react";
import { deleteRecord, toggleActive } from "@/app/actions";
import { rowAction, rowActionDelete } from "@/components/forms/row-action-style";

export function PrintLink({ href, label = "Print" }: { href: string; label?: string }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" aria-label={label} title={label} className={rowAction}>
      <Printer />
    </a>
  );
}

export function EditLink({ href, label = "Edit" }: { href: string; label?: string }) {
  return (
    <Link href={href} scroll={false} aria-label={label} title={label} className={rowAction}>
      <Pencil />
    </Link>
  );
}

export function DeleteButton({ entity, id, label = "Delete" }: { entity: string; id: number; label?: string }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={pending}
      className={rowActionDelete}
      onClick={() => {
        if (!window.confirm("Delete this entry? This cannot be undone.")) return;
        start(async () => {
          const res = await deleteRecord(entity, id);
          if (!res.ok) window.alert(res.error ?? "Could not delete");
        });
      }}
    >
      <Trash2 />
    </button>
  );
}

export function ToggleActiveButton({ entity, id, active }: { entity: string; id: number; active: boolean }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const res = await toggleActive(entity, id);
          if (!res.ok) window.alert(res.error ?? "Could not change");
        })
      }
      className="inline-flex h-7 cursor-pointer items-center rounded-md px-2 text-xs text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 disabled:opacity-50"
    >
      {active ? "Deactivate" : "Activate"}
    </button>
  );
}
