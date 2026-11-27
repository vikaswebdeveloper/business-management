export const rowAction =
  "inline-flex size-7 items-center justify-center rounded-md text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 disabled:opacity-50 [&_svg]:size-3.5";

export const rowActionDelete = `${rowAction} hover:bg-destructive/10! hover:text-destructive!`;
export const rowActionWhatsapp = `${rowAction} text-emerald-600! hover:bg-emerald-500/10! hover:text-emerald-600!`;
export const rowActionCleared = `${rowAction} hover:bg-emerald-500/10! hover:text-emerald-600!`;
export const rowActionBounced = `${rowAction} hover:bg-rose-500/10! hover:text-rose-600!`;
