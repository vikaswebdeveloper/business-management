"use client";

import { IntentLink as Link } from "@/components/layout/intent-link";
import { usePathname } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  BookOpen,
  Boxes,
  Building2,
  BriefcaseBusiness,
  CalendarDays,
  CreditCard,
  ChevronLeft,
  History,
  Hourglass,
  LayoutDashboard,
  LogOut,
  Landmark,
  Scale,
  ClipboardList,
  Mail,
  Menu,
  MessageSquare,
  Receipt,
  Route,
  Settings,
  Tag,
  TrendingUp,
  Undo2,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { InstallButton } from "@/components/layout/pwa";
import { keyForHref } from "@/lib/shortcuts";
import { ADMIN_NAV, NAV_GROUPS, PLATFORM_NAV, ROLE_LABEL, TAB_PAGE_TITLES, type NavGroup } from "@/lib/constants";
import { BusinessSwitcher } from "@/components/admin/business-controls";
import { initials } from "@/lib/format";
import { logout } from "@/app/auth-actions";
import { cn } from "@/lib/utils";

const ICONS: Record<string, LucideIcon> = {
  Building2,
  LayoutDashboard,
  ArrowDownToLine,
  ArrowUpFromLine,
  Boxes,
  Tag,
  Route,
  Wallet,
  Receipt,
  Undo2,
  BookOpen,
  CalendarDays,
  CreditCard,
  MessageSquare,
  Mail,
  Hourglass,
  Users,
  TrendingUp,
  Landmark,
  Scale,
  ClipboardList,
  History,
  Settings,
};

export type SidebarUser = {
  id: number;
  name: string;
  role: "PLATFORM" | "ADMIN" | "OWNER" | "STAFF";
  business: { id: number; name: string; type: string; trips: boolean } | null;
  /** an admin's businesses, for the switcher */
  businesses: { id: number; name: string }[];
} | null;

function groupsFor(user: SidebarUser): NavGroup[] {
  // while the login is still loading show no links, so nobody briefly sees entries that are not theirs
  if (!user) return [];
  if (user.role === "PLATFORM") return PLATFORM_NAV;
  const owner = user?.role === "OWNER" || user?.role === "ADMIN";
  const trips = !!user.business?.trips;
  const groups = user && !user.business
    ? []
    : NAV_GROUPS.map((g) => ({
        ...g,
        items: g.items.filter((i) => (owner || !i.owner) && (!i.trips || trips)),
      })).filter((g) => g.items.length > 0);
  return user?.role === "ADMIN" ? [...ADMIN_NAV, ...groups] : groups;
}

function brandSubtitle(user: SidebarUser): string | undefined {
  if (!user) return undefined;
  if (user.role === "PLATFORM") return "Platform";
  return user.business?.name ?? "Your organisation";
}

function isActive(pathname: string | null, href: string) {
  if (!pathname) return false;
  // the platform's first page is also the home of its customer pages
  if (href === "/platform") return pathname === href || pathname.startsWith("/platform/customers");
  return pathname === href || pathname.startsWith(href + "/");
}

const tipClass =
  "sb-tip bg-brand px-2.5 py-1 text-[13px] font-medium text-white shadow-lg shadow-primary/30 [&>:last-child]:bg-primary [&>:last-child]:fill-primary";

function Brand({ subtitle }: { subtitle?: string }) {
  return (
    <Link
      href="/"
      aria-label="Business Manager home"
      className="flex items-center rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
    >
      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-brand text-white shadow-md shadow-primary/30">
        <BriefcaseBusiness className="size-4" />
      </span>
      <span className="ml-2.5 max-w-40 overflow-hidden whitespace-nowrap transition-[opacity,max-width,margin] duration-300 ease-in-out motion-reduce:transition-none sb-collapsed:ml-0 sb-collapsed:max-w-0 sb-collapsed:opacity-0">
        <span className="block text-sm leading-tight font-semibold">
          Business <span className="text-brand">Manager</span>
        </span>
        <span className="block max-w-36 truncate text-[11px] leading-tight text-muted-foreground" data-business-name>
          {subtitle ?? "Business management"}
        </span>
      </span>
    </Link>
  );
}

function NavLinks({
  groups,
  pathname,
  tips,
  onNavigate,
}: {
  groups: NavGroup[];
  pathname: string | null;
  tips: boolean;
  onNavigate?: () => void;
}) {
  return (
    <>
      {groups.map((g, gi) => (
        <div key={g.title} className="grid gap-1">
          {gi > 0 && (
            <div className="mx-2 mb-0 h-px max-h-0 bg-sidebar-border opacity-0 transition-[max-height,opacity,margin] duration-300 ease-in-out motion-reduce:transition-none sb-collapsed:mb-1 sb-collapsed:max-h-px sb-collapsed:opacity-100" />
          )}
          <div className="max-h-6 overflow-hidden px-2.5 pb-0.5 text-[10px] font-semibold tracking-wider text-muted-foreground/80 uppercase transition-[max-height,opacity,padding] duration-300 ease-in-out motion-reduce:transition-none sb-collapsed:max-h-0 sb-collapsed:pb-0 sb-collapsed:opacity-0">
            {g.title}
          </div>
          {g.items.map((item) => {
            const Icon = ICONS[item.icon] ?? LayoutDashboard;
            const active = isActive(pathname, item.href) || (item.also ?? []).some((h) => isActive(pathname, h));
            // the keyboard shortcut, shown on the desktop menu only
            const hint = tips ? keyForHref(item.href) : undefined;
            const link = (
              <Link
                href={item.href}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "group flex items-center rounded-lg px-2.5 py-1.5 text-sm text-sidebar-foreground/80 transition-[padding,background-color] duration-300 ease-in-out outline-none hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-ring/60 motion-reduce:transition-none sb-collapsed:px-[0.55rem]",
                  active && "bg-brand font-medium text-white shadow-md shadow-primary/25 hover:bg-brand",
                )}
              />
            );
            const inner = (
              <>
                <span
                  className={cn(
                    "grid size-6 shrink-0 place-items-center rounded-md bg-primary/10 text-primary transition-[width,height,transform] duration-300 ease-in-out group-hover:scale-110 motion-reduce:transition-none sb-collapsed:size-8",
                    active && "bg-white/20 text-white",
                  )}
                >
                  <Icon className="size-3.5 transition-[width,height] duration-300 sb-collapsed:size-4" />
                </span>
                <span className="ml-2.5 max-w-44 truncate transition-[opacity,max-width,margin] duration-300 ease-in-out motion-reduce:transition-none sb-collapsed:ml-0 sb-collapsed:max-w-0 sb-collapsed:opacity-0">
                  {item.label}
                </span>
                {hint && (
                  // drawn from the data attribute by CSS, so it is not part of the link's name or text
                  <span
                    aria-hidden
                    data-shortcut-hint={hint}
                    className={cn(
                      "ml-auto pl-2 font-mono text-[10px] text-muted-foreground/70 opacity-0 transition-opacity group-hover:opacity-100 after:content-[attr(data-shortcut-hint)] sb-collapsed:hidden",
                      active && "text-white/70",
                    )}
                  />
                )}
              </>
            );
            if (!tips) {
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onNavigate}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "group flex items-center rounded-lg px-2.5 py-1.5 text-sm text-sidebar-foreground/80 outline-none hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-ring/60",
                    active && "bg-brand font-medium text-white shadow-md shadow-primary/25 hover:bg-brand",
                  )}
                >
                  {inner}
                </Link>
              );
            }
            return (
              <Tooltip key={item.href}>
                <TooltipTrigger render={link}>{inner}</TooltipTrigger>
                <TooltipContent side="right" sideOffset={10} className={tipClass}>
                  {item.label}
                  {hint ? ` (${hint})` : ""}
                </TooltipContent>
              </Tooltip>
            );
          })}
        </div>
      ))}
    </>
  );
}

function UserBox({ user, tips, onNavigate }: { user: SidebarUser; tips: boolean; onNavigate?: () => void }) {
  if (!user) return <div className="h-[4.5rem] shrink-0 border-t" />;
  const account = (
    <Link
      href="/account"
      onClick={onNavigate}
      className="flex min-w-0 items-center rounded-lg p-1 outline-none hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-ring/60"
    >
      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-brand text-xs font-semibold text-white">
        {initials(user.name)}
      </span>
      <span className="ml-2.5 min-w-0 max-w-32 overflow-hidden transition-[opacity,max-width,margin] duration-300 ease-in-out motion-reduce:transition-none sb-collapsed:ml-0 sb-collapsed:max-w-0 sb-collapsed:opacity-0">
        <span className="block truncate text-sm leading-tight font-medium">{user.name}</span>
        <span className="block text-xs leading-tight text-muted-foreground">{ROLE_LABEL[user.role] ?? user.role}</span>
      </span>
    </Link>
  );
  const out = (
    <button
      type="submit"
      aria-label="Log out"
      className="inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-foreground outline-none transition-colors hover:bg-destructive/10 hover:text-destructive focus-visible:ring-2 focus-visible:ring-ring/60"
    >
      <LogOut className="size-4" />
    </button>
  );
  return (
    <div className="flex shrink-0 items-center justify-between gap-1 border-t p-3 transition-[padding] duration-300 sb-collapsed:flex-col sb-collapsed:px-2">
      {tips ? (
        <Tooltip>
          <TooltipTrigger render={account} />
          <TooltipContent side="right" sideOffset={10} className={tipClass}>
            My account · {user.name}
          </TooltipContent>
        </Tooltip>
      ) : (
        account
      )}
      <form action={logout}>
        {tips ? (
          <Tooltip>
            <TooltipTrigger render={out} />
            <TooltipContent side="right" sideOffset={10} className={tipClass}>
              Log out
            </TooltipContent>
          </Tooltip>
        ) : (
          out
        )}
      </form>
    </div>
  );
}

// ---- collapsed state (CSS driven; only the edge button reads it)
function subscribeSidebar(cb: () => void) {
  const obs = new MutationObserver(cb);
  obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-sidebar"] });
  return () => obs.disconnect();
}
const collapsedNow = () => document.documentElement.dataset.sidebar === "collapsed";

function toggleSidebar() {
  const root = document.documentElement;
  const next = root.dataset.sidebar !== "collapsed";
  if (next) root.dataset.sidebar = "collapsed";
  else delete root.dataset.sidebar;
  try {
    localStorage.setItem("sidebar", next ? "collapsed" : "expanded");
  } catch {}
}

function EdgeToggle() {
  const collapsed = useSyncExternalStore(subscribeSidebar, collapsedNow, () => false);
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== "b") return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      e.preventDefault();
      toggleSidebar();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const label = collapsed ? "Expand sidebar" : "Collapse sidebar";
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            type="button"
            onClick={toggleSidebar}
            aria-label={label}
            aria-expanded={!collapsed}
            suppressHydrationWarning
            className={cn(
              "absolute -right-3.5 z-10 grid size-7 -translate-y-1/2 cursor-pointer place-items-center rounded-full border border-sidebar-border bg-card text-muted-foreground shadow-md transition-[top,background-color,color] duration-300 ease-in-out outline-none hover:border-primary/50 hover:bg-primary hover:text-white focus-visible:ring-2 focus-visible:ring-ring/60 motion-reduce:transition-none",
              collapsed ? "top-[5.75rem]" : "top-14",
            )}
          />
        }
      >
        <ChevronLeft
          className={cn("size-4 transition-transform duration-300 motion-reduce:transition-none", collapsed && "rotate-180")}
        />
      </TooltipTrigger>
      <TooltipContent side="right" sideOffset={8} className="bg-brand px-2.5 py-1 text-[13px] font-medium text-white [&>:last-child]:bg-primary [&>:last-child]:fill-primary">
        {label}
        <kbd className="rounded bg-white/20 px-1 text-[11px]">Ctrl B</kbd>
      </TooltipContent>
    </Tooltip>
  );
}

export function SidebarView({ user, pathname }: { user: SidebarUser; pathname: string | null }) {
  const groups = groupsFor(user);
  return (
    <aside className="sticky top-0 z-30 hidden h-svh w-60 shrink-0 flex-col border-r border-sidebar-border bg-sidebar transition-[width] duration-300 ease-in-out motion-reduce:transition-none sb-collapsed:w-[4.25rem] lg:flex">
      <div className="relative h-14 shrink-0 border-b border-sidebar-border transition-[height] duration-300 ease-in-out motion-reduce:transition-none sb-collapsed:h-[5.75rem]">
        <div className="absolute top-3 left-4 flex items-center transition-[left] duration-300 ease-in-out motion-reduce:transition-none sb-collapsed:left-[calc(50%-1rem)]">
          <Brand subtitle={brandSubtitle(user)} />
        </div>
        <div className="absolute top-3 right-4 transition-[top,right] duration-300 ease-in-out motion-reduce:transition-none sb-collapsed:top-[3.25rem] sb-collapsed:right-[calc(50%-1rem)]">
          <ThemeToggle />
        </div>
      </div>
      <EdgeToggle />
      <nav className="flex flex-1 flex-col gap-3 overflow-x-hidden overflow-y-auto px-3 py-3 transition-[padding,gap] duration-300 ease-in-out motion-reduce:transition-none sb-collapsed:gap-2 sb-collapsed:px-2">
        {user?.role === "ADMIN" && user.businesses.length > 0 && (
          <BusinessSwitcher businesses={user.businesses} currentId={user.business?.id ?? null} />
        )}
        <NavLinks groups={groups} pathname={pathname} tips />
      </nav>
      <InstallButton />
      <UserBox user={user} tips />
    </aside>
  );
}

export function SidebarLive({ user }: { user: SidebarUser }) {
  const pathname = usePathname();
  return <SidebarView user={user} pathname={pathname} />;
}

export function pageTitle(pathname: string | null): string {
  if (!pathname) return "Business Manager";
  if (pathname.startsWith("/account")) return "My account";
  if (pathname.startsWith("/businesses")) return "Businesses";
  if (pathname.startsWith("/billing")) return "Billing";
  if (pathname.startsWith("/platform/payments")) return "Payments";
  if (pathname.startsWith("/platform/queries")) return "Messages";
  if (pathname.startsWith("/platform/emails")) return "Emails";
  if (pathname.startsWith("/platform/settings")) return "Site settings";
  if (pathname.startsWith("/platform")) return "Customers";
  for (const [href, title] of Object.entries(TAB_PAGE_TITLES)) if (isActive(pathname, href)) return title;
  for (const g of NAV_GROUPS)
    for (const i of g.items) if (isActive(pathname, i.href)) return i.label;
  return "Business Manager";
}

export function MobileNavView({ user, pathname }: { user: SidebarUser; pathname: string | null }) {
  const [open, setOpen] = useState(false);
  const groups = groupsFor(user);
  return (
    <>
      <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-sidebar-border bg-sidebar/85 px-3 backdrop-blur lg:hidden">
        <button
          type="button"
          aria-label="Open menu"
          onClick={() => setOpen(true)}
          className="grid size-10 cursor-pointer place-items-center rounded-xl outline-none hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-ring/60"
        >
          <Menu className="size-6" />
        </button>
        <h2 className="min-w-0 flex-1 truncate text-base font-semibold">{pageTitle(pathname)}</h2>
        <ThemeToggle />
      </header>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" showCloseButton={false} className="w-72 max-w-[85vw] gap-0 bg-sidebar p-0">
          <SheetTitle className="sr-only">Menu</SheetTitle>
          <div className="flex h-14 shrink-0 items-center border-b px-4">
            <Brand subtitle={brandSubtitle(user)} />
          </div>
          <nav className="flex flex-1 flex-col gap-3 overflow-y-auto px-3 py-3">
            {user?.role === "ADMIN" && user.businesses.length > 0 && (
              <BusinessSwitcher businesses={user.businesses} currentId={user.business?.id ?? null} />
            )}
            <NavLinks groups={groups} pathname={pathname} tips={false} onNavigate={() => setOpen(false)} />
          </nav>
          <InstallButton />
          <UserBox user={user} tips={false} onNavigate={() => setOpen(false)} />
        </SheetContent>
      </Sheet>
    </>
  );
}

export function MobileNavLive({ user }: { user: SidebarUser }) {
  const pathname = usePathname();
  return <MobileNavView user={user} pathname={pathname} />;
}
