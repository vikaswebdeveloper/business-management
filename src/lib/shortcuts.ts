// Keyboard shortcuts, Tally-style. Pure data and matching, shared by the shortcut handler, the help dialog,
// the command palette and the sidebar hints.

export type Shortcut = {
  /** what is shown, e.g. "F8" or "Alt+S" */
  keys: string;
  label: string;
  /** where it goes; "new" shortcuts add ?new=<dialog> so the page opens its "New" dialog */
  href: string;
  group: "New entry" | "Go to";
  /** only owners (and administrators) may use it */
  owner?: boolean;
};

export const SHORTCUTS: Shortcut[] = [
  { keys: "F8", label: "New sale", href: "/outgoing?new=sale", group: "New entry" },
  { keys: "F9", label: "New purchase", href: "/incoming?new=purchase", group: "New entry" },
  { keys: "F6", label: "Receipt (money received)", href: "/payments?new=receipt", group: "New entry" },
  { keys: "F5", label: "Payment (money paid)", href: "/payments?new=payment", group: "New entry" },
  { keys: "Alt+E", label: "New expense", href: "/expenses?new=expense", group: "New entry" },
  { keys: "Alt+R", label: "New return", href: "/returns?new=return", group: "New entry" },
  { keys: "Alt+D", label: "Dashboard", href: "/dashboard", group: "Go to", owner: true },
  { keys: "Alt+S", label: "Sales", href: "/outgoing", group: "Go to" },
  { keys: "Alt+P", label: "Purchases", href: "/incoming", group: "Go to" },
  { keys: "Alt+L", label: "Clients & suppliers", href: "/ledger", group: "Go to", owner: true },
  { keys: "Alt+K", label: "Products & stock", href: "/stock", group: "Go to" },
  { keys: "Alt+G", label: "GST returns", href: "/gst", group: "Go to", owner: true },
  { keys: "Alt+T", label: "Daily summary", href: "/summary", group: "Go to", owner: true },
];

/** Shortcuts that only open something on the current page. */
export const PAGE_KEYS = [
  { keys: "/", label: "Search this page" },
  { keys: "Ctrl+K", label: "Find any page or action" },
  { keys: "?", label: "Show these shortcuts" },
  { keys: "Esc", label: "Close a dialog" },
];

export type KeyLike = { key: string; code?: string; altKey: boolean; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean };

/** The shortcut a key press stands for, if any. Uses `code` for Alt combinations (Alt changes `key` on a Mac). */
export function matchShortcut(e: KeyLike, list: Shortcut[] = SHORTCUTS): Shortcut | undefined {
  if (e.ctrlKey || e.metaKey) return undefined;
  if (/^F\d+$/.test(e.key) && !e.altKey && !e.shiftKey) return list.find((s) => s.keys === e.key);
  if (e.altKey && !e.shiftKey) {
    const letter = e.code?.startsWith("Key") ? e.code.slice(3) : e.key.toUpperCase();
    return list.find((s) => s.keys === `Alt+${letter}`);
  }
  return undefined;
}

/** Shortcuts this login may use. */
export function shortcutsFor(owner: boolean): Shortcut[] {
  return SHORTCUTS.filter((s) => owner || !s.owner);
}

/** The "go to" key of a menu link, for the sidebar hint. */
export function keyForHref(href: string): string | undefined {
  return SHORTCUTS.find((s) => s.group === "Go to" && s.href === href)?.keys;
}

/** Loose search for the command palette: every typed word must appear, in order of the letters. */
export function fuzzyMatch(query: string, text: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const t = text.toLowerCase();
  return q.split(/\s+/).every((word) => {
    let i = 0;
    for (const ch of word) {
      i = t.indexOf(ch, i);
      if (i < 0) return false;
      i++;
    }
    return true;
  });
}
