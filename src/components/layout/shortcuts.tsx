"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CornerDownLeft, Keyboard, Search } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { NAV_GROUPS } from "@/lib/constants";
import { PAGE_KEYS, fuzzyMatch, matchShortcut, shortcutsFor, type Shortcut } from "@/lib/shortcuts";
import { cn } from "@/lib/utils";

const OPEN_HELP = "bm:shortcuts-help";

/** Opens the shortcuts help from anywhere (e.g. a footer link). */
export function openShortcutsHelp() {
  window.dispatchEvent(new Event(OPEN_HELP));
}

export function ShortcutsHelpButton({ className }: { className?: string }) {
  return (
    <button type="button" onClick={openShortcutsHelp} className={cn("inline-flex items-center gap-1 hover:text-primary", className)} data-shortcuts-link>
      <Keyboard className="size-3.5" /> Keyboard shortcuts
    </button>
  );
}

export function Kbd({ children, className }: { children: React.ReactNode; className?: string }) {
  return <kbd className={cn("rounded border bg-muted px-1.5 py-0.5 font-mono text-[11px] leading-none text-muted-foreground", className)}>{children}</kbd>;
}

function typingIn(el: EventTarget | null): boolean {
  const t = el as HTMLElement | null;
  if (!t) return false;
  return t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName);
}

const dialogOpen = () => !!document.querySelector('[role="dialog"], [role="alertdialog"]');

type Entry = { label: string; href: string; keys?: string; group: string };

/**
 * Keyboard shortcuts for the app, like Tally: F8 sale, F9 purchase, F6 receipt, F5 payment, Alt+letters to move
 * around, "/" to search, Ctrl+K to find any page and "?" for help. Ignored while typing or while a dialog is open,
 * so a key can never throw away a half-filled form.
 */
export function Shortcuts({ owner, trips }: { owner: boolean; trips: boolean }) {
  const router = useRouter();
  const [help, setHelp] = useState(false);
  const [palette, setPalette] = useState(false);
  const list = useMemo(() => shortcutsFor(owner), [owner]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setHelp(false);
        setPalette((v) => !v);
        return;
      }
      if (e.defaultPrevented || typingIn(e.target) || dialogOpen()) return;
      if (e.key === "/" && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const box = document.querySelector<HTMLInputElement>('main input[type="search"]');
        if (box) {
          e.preventDefault();
          box.focus();
          box.select();
        }
        return;
      }
      if (e.key === "?" && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        setHelp(true);
        return;
      }
      const s = matchShortcut(e, list);
      if (!s) return;
      e.preventDefault();
      router.push(s.href);
    };
    const onHelp = () => setHelp(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_HELP, onHelp);
    // marks the page as ready for keys (the shortcuts load just after the page shows)
    document.documentElement.dataset.shortcuts = "on";
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(OPEN_HELP, onHelp);
      delete document.documentElement.dataset.shortcuts;
    };
  }, [list, router]);

  const entries = useMemo<Entry[]>(() => {
    const actions: Entry[] = list.map((s) => ({ label: s.label, href: s.href, keys: s.keys, group: s.group }));
    const pages: Entry[] = NAV_GROUPS.flatMap((g) => g.items)
      .filter((i) => (owner || !i.owner) && (trips || !i.trips))
      .map((i) => ({ label: i.label, href: i.href, keys: list.find((s) => s.href === i.href)?.keys, group: "Pages" }));
    const seen = new Set<string>();
    return [...actions.filter((a) => a.group === "New entry"), ...pages, { label: "My account", href: "/account", group: "Pages" }].filter((e) => {
      if (seen.has(e.href)) return false;
      seen.add(e.href);
      return true;
    });
  }, [list, owner, trips]);

  return (
    <>
      <ShortcutHelp open={help} onOpenChange={setHelp} list={list} />
      {palette && (
        <CommandPalette
          entries={entries}
          onClose={() => setPalette(false)}
          onGo={(href) => {
            setPalette(false);
            router.push(href);
          }}
        />
      )}
    </>
  );
}

function ShortcutHelp({ open, onOpenChange, list }: { open: boolean; onOpenChange: (v: boolean) => void; list: Shortcut[] }) {
  const groups: [string, { keys: string; label: string }[]][] = [
    ["New entry", list.filter((s) => s.group === "New entry")],
    ["Go to", list.filter((s) => s.group === "Go to")],
    ["On any page", PAGE_KEYS],
  ];
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl" data-shortcuts-help>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <Keyboard className="size-4 text-primary" /> Keyboard shortcuts
          </DialogTitle>
        </DialogHeader>
        <div className="grid gap-5 sm:grid-cols-2">
          {groups.map(([title, rows]) => (
            <section key={title} className={cn(title === "On any page" && "sm:col-span-2")}>
              <h3 className="mb-2 text-xs font-semibold tracking-wider text-muted-foreground uppercase">{title}</h3>
              <ul className={cn("grid gap-1.5 text-sm", title === "On any page" && "sm:grid-cols-2 sm:gap-x-6")}>
                {rows.map((r) => (
                  <li key={r.keys} className="flex items-center justify-between gap-3">
                    <span>{r.label}</span>
                    <Kbd>{r.keys}</Kbd>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">Shortcuts do nothing while you are typing in a box or a dialog is open, so you never lose a half-filled entry.</p>
      </DialogContent>
    </Dialog>
  );
}

function CommandPalette({ entries, onClose, onGo }: { entries: Entry[]; onClose: () => void; onGo: (href: string) => void }) {
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const shown = entries.filter((e) => fuzzyMatch(q, `${e.label} ${e.group}`));
  const at = Math.min(sel, Math.max(shown.length - 1, 0));

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-lg" showCloseButton={false} data-command-palette>
        <DialogTitle className="sr-only">Find a page or action</DialogTitle>
        <div className="relative border-b">
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            autoFocus
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setSel(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setSel(Math.min(at + 1, shown.length - 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setSel(Math.max(at - 1, 0));
              } else if (e.key === "Enter" && shown[at]) {
                e.preventDefault();
                onGo(shown[at].href);
              }
            }}
            placeholder="Find a page or action…"
            aria-label="Find a page or action"
            className="h-12 rounded-none border-0 pl-9 shadow-none focus-visible:ring-0"
          />
        </div>
        <ul role="listbox" aria-label="Results" className="max-h-80 overflow-y-auto p-1.5">
          {shown.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted-foreground">Nothing found.</li>}
          {shown.map((e, i) => (
            <li
              key={e.href}
              role="option"
              aria-selected={i === at}
              onMouseEnter={() => setSel(i)}
              onClick={() => onGo(e.href)}
              className={cn("flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm", i === at && "bg-primary/10 text-primary")}
            >
              <span className="flex-1">{e.label}</span>
              <span className="text-xs text-muted-foreground">{e.group}</span>
              {e.keys && <Kbd>{e.keys}</Kbd>}
              {i === at && <CornerDownLeft className="size-3.5 text-muted-foreground" />}
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
