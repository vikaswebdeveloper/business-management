"use client";

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useFormAction } from "@/components/forms/use-form-action";
import { FormError } from "@/components/forms/fields";
import type { ActionState } from "@/lib/action-types";
import { cn } from "@/lib/utils";

/**
 * "New" dialogs open from a button, or from the URL (?new=<shortcut>, used by the keyboard shortcuts).
 * Edit dialogs are driven by the URL (?edit=<id>), one per page.
 */
export function EntryDialog({
  title,
  triggerLabel,
  triggerVariant = "default",
  edit,
  editParam = "edit",
  action,
  wide,
  submitLabel,
  id,
  shortcut,
  children,
}: {
  title: string;
  triggerLabel?: string;
  triggerVariant?: "default" | "outline" | "secondary";
  edit?: boolean;
  editParam?: string;
  action: (fd: FormData) => Promise<ActionState>;
  wide?: boolean;
  submitLabel?: string;
  id?: number;
  /** opens this "New" dialog when the URL has ?new=<shortcut> (e.g. F8 goes to /outgoing?new=sale) */
  shortcut?: string;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [open, setOpen] = useState(!!edit);
  const fromUrl = !edit && !!shortcut && sp.get("new") === shortcut;
  const isOpen = open || fromUrl;

  function dropParam(key: string) {
    const p = new URLSearchParams(sp.toString());
    p.delete(key);
    const qs = p.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }
  const closeEdit = () => dropParam(editParam);

  const { onSubmit, pending, error, setError } = useFormAction(action, (form) => {
    setOpen(false);
    if (edit) closeEdit();
    else {
      form.reset();
      if (fromUrl) dropParam("new");
    }
  });

  function onOpenChange(next: boolean) {
    setOpen(next);
    if (!next) {
      setError(null);
      if (edit) closeEdit();
      else if (fromUrl) dropParam("new");
    }
  }

  return (
    <>
      {!edit && triggerLabel && (
        <Button type="button" variant={triggerVariant} onClick={() => setOpen(true)}>
          <Plus className="size-4" />
          {triggerLabel}
        </Button>
      )}
      <Dialog open={isOpen} onOpenChange={onOpenChange}>
        <DialogContent className={cn("gap-0 overflow-hidden p-0", wide ? "sm:max-w-2xl" : "sm:max-w-lg")}>
          <DialogHeader className="px-4 pt-4 pb-3">
            <DialogTitle className="text-base">{title}</DialogTitle>
          </DialogHeader>
          <form onSubmit={onSubmit} noValidate>
            {id !== undefined && <input type="hidden" name="id" value={id} />}
            <div className="grid max-h-[65vh] grid-cols-1 gap-4 overflow-y-auto px-4 pb-4 sm:grid-cols-2">
              {children}
              <FormError message={error} />
            </div>
            <div className="flex justify-end gap-2 border-t bg-muted/50 px-4 py-3">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={pending}>
                {pending ? "Saving…" : (submitLabel ?? (edit ? "Save changes" : "Save"))}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
