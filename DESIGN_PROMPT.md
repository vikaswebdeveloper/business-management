# Prompt 1 of 2: DESIGN (look, layout, motion, responsiveness)

Paste this prompt together with `FEATURES_PROMPT.md`. This one defines exactly how the app must LOOK and BEHAVE visually. The features prompt defines what it DOES. Build everything below exactly; do not simplify, skip or "improve" anything.

---

## 0. Ground rules

- App name shown in the UI: **Business Manager** (the word "Manager" is drawn with the brand gradient as text). Subtitle under the logo in the sidebar: **Surat · Trading**.
- Style: professional, minimal, but colorful. Indigo + violet brand. Light and dark mode.
- Never use em dashes or en dashes anywhere (UI text, comments, docs). Use a plain hyphen "-" only. Ranges are written "1-30".
- UI library: **shadcn/ui on Base UI** (`@base-ui/react`), style preset `base-nova`, base color `neutral`, CSS variables on, icon library **lucide-react**. Components used: button, card, input, label, table, badge, dialog, textarea, separator, tabs, sheet, select, tooltip. Base UI uses the `render` prop (not `asChild`).
- Tailwind CSS v4 (CSS-first config in `src/app/globals.css`, `@import "tailwindcss"; @import "tw-animate-css"; @import "shadcn/tailwind.css";`).
- Fonts: **Geist** (sans, CSS var `--font-sans`) and **Geist Mono** (`--font-geist-mono`) via `next/font/google`.
- Base font size: `html { font-size: 15px }` (everything in rem becomes about 6% smaller than default).
- Charts: **Recharts**.
- Red is reserved for real losses only (see section 13).
- Respect `prefers-reduced-motion` everywhere an animation exists.

## 1. Color tokens (exact values)

Dark mode is a class `.dark` on `<html>`, declared with `@custom-variant dark (&:is(.dark *));`.

### Light (`:root`)

```
color-scheme: light;
--background: oklch(0.975 0.008 285);
--foreground: oklch(0.22 0.04 275);
--card: oklch(1 0 0);
--card-foreground: oklch(0.22 0.04 275);
--popover: oklch(1 0 0);
--popover-foreground: oklch(0.22 0.04 275);
--primary: oklch(0.51 0.23 277);          /* indigo */
--primary-foreground: oklch(0.985 0 0);
--brand-2: oklch(0.54 0.25 293);          /* violet */
--brand-gradient: linear-gradient(135deg, oklch(0.51 0.23 277), oklch(0.54 0.25 293));
--secondary: oklch(0.95 0.025 285);
--secondary-foreground: oklch(0.36 0.15 280);
--muted: oklch(0.955 0.012 285);
--muted-foreground: oklch(0.5 0.03 275);
--accent: oklch(0.95 0.03 285);
--accent-foreground: oklch(0.36 0.15 280);
--destructive: oklch(0.577 0.245 27.325);
--border: oklch(0.91 0.015 285);
--input: oklch(0.89 0.02 285);
--ring: oklch(0.62 0.18 280);
--chart-1: oklch(0.51 0.23 277);
--chart-2: oklch(0.54 0.25 293);
--chart-3: oklch(0.7 0.15 162);
--chart-4: oklch(0.77 0.16 70);
--chart-5: oklch(0.65 0.2 15);
--radius: 0.75rem;
--sidebar: oklch(1 0 0);
--sidebar-foreground: oklch(0.3 0.04 275);
--sidebar-primary: oklch(0.51 0.23 277);
--sidebar-primary-foreground: oklch(0.985 0 0);
--sidebar-accent: oklch(0.955 0.03 285);
--sidebar-accent-foreground: oklch(0.36 0.15 280);
--sidebar-border: oklch(0.92 0.015 285);
--sidebar-ring: oklch(0.62 0.18 280);
/* KPI accents by meaning */
--acc-blue: oklch(0.55 0.22 265);
--acc-sky: oklch(0.62 0.14 230);
--acc-green: oklch(0.6 0.15 160);
--acc-amber: oklch(0.7 0.16 70);
--acc-orange: oklch(0.66 0.18 45);
--acc-violet: oklch(0.56 0.22 295);
--acc-indigo: oklch(0.5 0.2 275);
--acc-red: oklch(0.58 0.22 25);
/* KPI accents by position (fallback cycle) */
--kpi-1: oklch(0.55 0.22 265); /* blue */
--kpi-2: oklch(0.6 0.15 160);  /* emerald */
--kpi-3: oklch(0.7 0.16 65);   /* amber */
--kpi-4: oklch(0.56 0.22 295); /* violet */
/* chart palette (validated categorical order) */
--series-1: #257de0; --series-2: #f47230; --series-3: #00b894;
--series-4: #f2a600; --series-5: #ee7fac; --series-6: #008a17;
--status-critical: #dc3c3d; /* losses only */
--status-warning: #f59e0b;  /* low stock, warnings */
--status-good: #0aac23;
```

### Dark (`.dark`)

```
color-scheme: dark;
--background: oklch(0.16 0.03 275);
--foreground: oklch(0.95 0.01 285);
--card: oklch(0.205 0.035 275);
--card-foreground: oklch(0.95 0.01 285);
--popover: oklch(0.22 0.04 275);
--popover-foreground: oklch(0.95 0.01 285);
--primary: oklch(0.68 0.17 277);
--primary-foreground: oklch(0.16 0.03 275);
--brand-2: oklch(0.7 0.18 293);
--brand-gradient: linear-gradient(135deg, oklch(0.56 0.22 277), oklch(0.58 0.24 293));
--secondary: oklch(0.27 0.05 278);
--secondary-foreground: oklch(0.88 0.06 285);
--muted: oklch(0.25 0.035 275);
--muted-foreground: oklch(0.72 0.03 280);
--accent: oklch(0.28 0.06 280);
--accent-foreground: oklch(0.9 0.05 285);
--destructive: oklch(0.704 0.191 22.216);
--border: oklch(1 0 0 / 9%);
--input: oklch(1 0 0 / 14%);
--ring: oklch(0.6 0.16 280);
--chart-1: oklch(0.68 0.17 277); --chart-2: oklch(0.7 0.18 293); --chart-3: oklch(0.72 0.14 162);
--chart-4: oklch(0.8 0.15 70);   --chart-5: oklch(0.7 0.18 15);
--sidebar: oklch(0.19 0.035 275);
--sidebar-foreground: oklch(0.9 0.02 285);
--sidebar-primary: oklch(0.68 0.17 277);
--sidebar-primary-foreground: oklch(0.985 0 0);
--sidebar-accent: oklch(0.27 0.05 278);
--sidebar-accent-foreground: oklch(0.95 0.02 285);
--sidebar-border: oklch(1 0 0 / 8%);
--sidebar-ring: oklch(0.6 0.16 280);
--acc-blue: oklch(0.7 0.16 265);  --acc-sky: oklch(0.74 0.12 230);  --acc-green: oklch(0.74 0.14 160);
--acc-amber: oklch(0.8 0.14 75);  --acc-orange: oklch(0.75 0.15 50); --acc-violet: oklch(0.72 0.16 295);
--acc-indigo: oklch(0.68 0.15 275); --acc-red: oklch(0.7 0.18 25);
--kpi-1: oklch(0.7 0.16 265); --kpi-2: oklch(0.74 0.14 160); --kpi-3: oklch(0.8 0.14 70); --kpi-4: oklch(0.7 0.17 295);
--series-1: #338ced; --series-2: #e76624; --series-3: #00a888;
--series-4: #d28e05; --series-5: #e24d8b; --series-6: #0aac23;
```

### Utilities (in globals.css)

- `@utility bg-brand { background-image: var(--brand-gradient); }`
- `@utility text-brand { background-image: var(--brand-gradient); background-clip: text; color: transparent; }`
- `@utility app-backdrop`: `background: var(--background)` plus a `&::before` pseudo-layer with `position: fixed; inset: 0; z-index: -1; pointer-events: none;` holding two soft radial glows: `radial-gradient(60rem 30rem at 100% -10%, color-mix(in oklch, var(--brand-2) 10%, transparent), transparent 70%)` and `radial-gradient(50rem 30rem at -10% 0%, color-mix(in oklch, var(--primary) 9%, transparent), transparent 70%)`. Never use `background-attachment: fixed` (it repaints on scroll).
- `html { background: var(--background) }` so the color never ends at the viewport.
- `.tabular-nums { font-variant-numeric: tabular-nums; }` used on every number.
- `<body className="app-backdrop flex min-h-full">`.
- Viewport theme color: light `#4f46e5`, dark `#13142a`.

## 2. Component restyles (shadcn defaults changed)

- **Button default variant**: `bg-brand text-white shadow-sm shadow-primary/25 hover:brightness-110`. Default size height `h-9`, `px-3`.
- **Input**: height `h-9`.
- **Card**: `rounded-xl bg-card shadow-sm shadow-primary/5 ring-1 ring-foreground/8` (softer than default).
- **Dialog overlay**: `bg-black/25`, NO backdrop blur.
- **Select (dropdowns everywhere)**: trigger `h-9 bg-card shadow-xs cursor-pointer rounded-lg border-input`, hover `border-primary/40`, while open `border-primary/60 ring-3 ring-primary/15`, chevron rotates 180° when open (`group/select` + `group-data-popup-open/select:rotate-180`, 200ms). Popup: `rounded-xl border border-border/60 bg-popover p-1 shadow-xl shadow-primary/10 ring-1 ring-foreground/5`, opens with fade + zoom 150ms. Items: `rounded-lg py-2 pl-2.5 pr-8`, highlighted `bg-accent`, selected item text `font-medium text-primary`, selected check indicator is a `size-5` round `bg-brand` circle with a white `size-3` check icon. Popup is NOT aligned over the trigger (`alignItemWithTrigger={false}`), it opens below.
- A wrapper `FancySelect` is used for every dropdown in the app (forms, filters, period picker). It submits through a hidden input (`name`), supports `placeholder`, `required`, `icon` (shown inside the trigger before the value), disabled options.
- **Table**: shadcn table. `TableCell` gets `suppressHydrationWarning` (see section 9). Tables live in a `relative w-full overflow-x-auto` container.
- **Tooltip**: shadcn tooltip on Base UI.
- **Row action buttons** (print / edit / delete / WhatsApp / cheque actions on every table row) do NOT use the generic Button. They use one short class: `inline-flex size-7 items-center justify-center rounded-md text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 disabled:opacity-50 [&_svg]:size-3.5` (the generic button class is ~800 characters and repeated 150 times made pages heavy). Delete hover is `hover:bg-destructive/10 hover:text-destructive`. WhatsApp is emerald. Cheque cleared is emerald, cheque bounced is rose.

## 3. App shell

- Root layout: `<html lang="en" suppressHydrationWarning>` with an inline `<script>` in `<head>` (before paint) that: reads `localStorage.theme`; if not "light"/"dark" uses `prefers-color-scheme`; toggles class `dark`; and if `localStorage.sidebar === "collapsed"` sets `document.documentElement.dataset.sidebar = "collapsed"`. Wrap in try/catch. This prevents any flash.
- App area (route group `(app)`): left desktop sidebar + right column (`flex min-h-svh min-w-0 flex-1 flex-col`) containing mobile top bar, `<main className="mx-auto w-full max-w-7xl flex-1 px-4 py-5 sm:px-6 sm:py-6 lg:px-8">`, footer, back-to-top button and the table-label helper.
- Desktop sidebar visible at `lg` and above; below `lg` a top bar with a slide-out menu.

## 4. Desktop sidebar (expanded)

- `aside`: `sticky top-0 z-30 hidden h-svh w-60 shrink-0 flex-col border-r border-sidebar-border bg-sidebar lg:flex` (solid background, no blur), `transition-[width] duration-300 ease-in-out motion-reduce:transition-none`.
- Header: `relative h-14 shrink-0 border-b`. Logo block absolutely positioned at `top-3 left-4`: a `size-8 rounded-lg bg-brand text-white shadow-md shadow-primary/30` square with lucide `BriefcaseBusiness` icon `size-4`, then (ml-2.5) two lines: "Business **Manager**" (`text-sm font-semibold`, "Manager" in `text-brand`) and "Surat · Trading" (`text-[11px] text-muted-foreground`). Theme toggle absolutely positioned at `top-3 right-4`.
- Navigation, grouped with small uppercase headings (`text-[10px] font-semibold tracking-wider text-muted-foreground/80 uppercase px-2.5 pb-0.5`). Groups and links in this order:
  - **Overview**: Dashboard (`LayoutDashboard`)
  - **Operations**: Product Incoming (`ArrowDownToLine`), Product Outgoing (`ArrowUpFromLine`), Stock (`Boxes`), Payments (`Wallet`), Expenses (`Receipt`), Returns & adjustments (`Undo2`)
  - **Accounts**: Ledger (Khata) (`BookOpen`), Dues ageing (`Hourglass`), Staff (`Users`), Profit & Loss (`TrendingUp`)
  - **Admin**: Activity log (`History`), Settings (`Settings`)
  - Staff users see only: Product Incoming, Product Outgoing, Stock, Payments, Expenses, Returns & adjustments (and the group heading "Operations" only). Empty groups are hidden.
- Nav container: `flex flex-1 flex-col gap-3 overflow-x-hidden overflow-y-auto px-3 py-3`, each group `grid gap-1`.
- Link: `group flex items-center rounded-lg px-2.5 py-1.5 text-sm text-sidebar-foreground/80 hover:bg-sidebar-accent`. Icon sits in a tile `size-6 rounded-md bg-primary/10 text-primary` (icon `size-3.5`) that scales to 110% on hover. Label after the icon with `ml-2.5`.
- Active link: `bg-brand font-medium text-white shadow-md shadow-primary/25`, its icon tile `bg-white/20 text-white`. Active when pathname equals the href ("/" exact) or starts with it.
- Optional "Install app" button above the user box (only when the browser offers installation): dashed `border-primary/40 bg-primary/5 text-primary text-xs rounded-lg`, download icon, text "Install app" and a muted "phone & desktop".
- User box at the bottom (`border-t p-3`): link to /account with a round `size-8 bg-brand` avatar showing initials (white, `text-xs font-semibold`), name (`text-sm font-medium`) and role "Owner"/"Staff" (`text-xs muted`); a log-out icon button on the right that turns red-tinted on hover.

## 5. Collapsible sidebar (icon rail) with animation

- State lives on `<html data-sidebar="collapsed">` plus `localStorage.sidebar` ("collapsed"/"expanded"). Applied before paint by the head script.
- Tailwind custom variants:
  - `@custom-variant sb-collapsed (&:is([data-sidebar="collapsed"] aside, [data-sidebar="collapsed"] aside *));` (only the desktop aside, never the mobile sheet)
  - `@custom-variant sb-collapsed-any (&:is([data-sidebar="collapsed"] *));`
- Collapsed width: `sb-collapsed:w-[4.25rem]`. Expanded width 15rem (w-60). Width animates 300ms ease-in-out.
- **Edge toggle button** on the sidebar's right wall: `absolute top-14 -right-3.5 z-10 size-7 -translate-y-1/2 rounded-full border border-sidebar-border bg-card text-muted-foreground shadow-md`, hover `bg-primary text-white border-primary/50`; contains a `ChevronLeft` that rotates 180° when collapsed; in collapsed mode the button moves to `top-[5.75rem]` (animated `transition-[top]`). `aria-label` "Collapse sidebar"/"Expand sidebar", `aria-expanded`. It has its own tooltip bubble: "Collapse sidebar" + a `<kbd>` "Ctrl B" chip (`bg-white/20 rounded px-1 text-[11px]`).
- Keyboard shortcut **Ctrl+B / Cmd+B** toggles (ignored while typing in input/textarea/contenteditable).
- **Everything animates together** (300ms, ease-in-out, `motion-reduce:transition-none`), no element may snap:
  - Header height grows `h-14 → h-[5.75rem]`; the logo glides from `left-4` to `left-[calc(50%-1rem)]` (centered); the theme toggle glides from `top-3 right-4` to `top-[3.25rem] right-[calc(50%-1rem)]` (centered under the logo).
  - Logo text: `ml-2.5 max-w-40 overflow-hidden whitespace-nowrap` → `ml-0 max-w-0 opacity-0` (transition opacity, max-width, margin).
  - Nav padding `px-3 → px-2`, group gap `3 → 2`.
  - Group headings fold: `max-h-6 → max-h-0 opacity-0 pb-0`; a 1px divider between groups (`mx-2 h-px bg-sidebar-border`) unfolds from `max-h-0 opacity-0` to `max-h-px opacity-100 mb-1`.
  - Link labels: `ml-2.5 max-w-44 truncate` → `ml-0 max-w-0 opacity-0`. Link padding becomes `px-[0.55rem]` so icons are centered. Icon tile grows `size-6 → size-8`, icon `size-3.5 → size-4`.
  - Install button folds away (max-height + opacity). User name fades (max-width + opacity); user box stacks avatar above the log-out button (`flex-col gap-1 px-2`).
- **Hover bubbles in collapsed mode**: every nav icon, the account avatar ("My account · <name>") and log out show their name in a tooltip to the right (`sideOffset 10`), styled `bg-brand px-2.5 py-1 text-[13px] font-medium text-white shadow-lg shadow-primary/30`, with the arrow recolored `[&>:last-child]:bg-primary [&>:last-child]:fill-primary`. Tooltip provider delay 120ms.
- Bubbles are hidden by CSS while expanded: `html:not([data-sidebar="collapsed"]) .sb-tip { display: none }` (the tooltip content has class `sb-tip`). The tooltip wrapper is ALWAYS rendered (never conditionally wrapped), and only the edge button reads the collapsed state in React. Reason: conditionally wrapping links remounts them (kills the animation) and re-rendering the sidebar on toggle causes jitter.
- Measured target: toggling stays at 60 fps with under 10ms of script.

## 6. Mobile / tablet (below lg)

- Sticky top bar `h-14 border-b bg-sidebar/85 backdrop-blur` (the ONLY blurred surface in the app): menu button (`Menu` icon size-6 in a size-10 rounded-xl button), current page name (`text-base font-semibold`, truncated), theme toggle on the right.
- Menu opens a left **Sheet** (`w-72 max-w-[85vw] bg-sidebar p-0`) containing the logo header (h-14), the same grouped navigation (closes on link click), install button, user box.
- No horizontal scrolling on any page at any width (390, 768, 1024, 1280, 1366, 1440 px).

## 7. Theme toggle (light / dark) with animation

- Round button `size-8 rounded-full border bg-card shadow-xs hover:bg-accent`. Sun icon (amber-500) and Moon icon (indigo-300) both mounted absolutely; the visible one is `rotate-0 scale-100 opacity-100`, the hidden one `-rotate-90 scale-0 opacity-0` (moon uses rotate-90). Icons have class `theme-icon` with `transition: transform 500ms cubic-bezier(0.34,1.56,0.64,1), opacity 300ms ease`.
- Uses `useSyncExternalStore` with a MutationObserver on the html class; server snapshot `null` (neutral icon until hydrated, no mismatch).
- Switching uses the **View Transitions API**: the new theme is revealed as a circle growing from the button's center to the farthest screen corner. CSS:
  - `::view-transition-old(root), ::view-transition-new(root) { animation: none; mix-blend-mode: normal; }`
  - `::view-transition-old(root) { z-index: 1 }`, `::view-transition-new(root) { z-index: 2; will-change: clip-path; animation: theme-reveal 600ms cubic-bezier(0.65,0,0.35,1) both; }`
  - `@keyframes theme-reveal { from { clip-path: circle(0px at var(--theme-x) var(--theme-y)) } to { clip-path: circle(var(--theme-r) at var(--theme-x) var(--theme-y)) } }`
  - JS sets `--theme-x/--theme-y/--theme-r` on html before starting.
- **No jitter**: during the switch add class `theme-switching` to html; CSS `.theme-switching *:not(.theme-icon), ::before, ::after { transition: none !important }`. Remove it one animation frame after `transition.finished`. Ignore clicks while a switch is running. Without the API or with reduced motion: switch instantly.
- Choice saved to `localStorage.theme`.

## 8. Page header, filters and controls

- **Page header**: column on small screens, row at `xl` (`xl:flex-row xl:items-end xl:justify-between`). Title `text-xl font-semibold tracking-tight`, under it a `h-1 w-10 rounded-full bg-brand` bar, then description `mt-2 max-w-3xl text-sm text-muted-foreground`. Controls container: `flex flex-wrap items-center gap-2 md:flex-nowrap xl:shrink-0` so period dropdown + dates + action buttons are ALWAYS one row from 768px up (they stack only on phones).
- **Date range filter**: one `FancySelect` "Period" (calendar icon in primary color inside the trigger, width `md:w-40`) with options This month, Last month, Last 3 months, Last 6 months, This year, Last year, and a disabled "Custom range" shown when dates don't match a preset. Then two date inputs (`h-9 bg-card shadow-xs md:w-34`) with "to" between. On phones: dropdown full width, then the two dates sharing a row. Changing anything removes `page` and `edit` from the URL.
- **Filter bar** (below the header on list pages): `rounded-2xl border bg-card p-2.5 shadow-xs`, column on small screens, `lg:flex-row lg:flex-wrap lg:items-center`. Search box first (`lg:min-w-48 lg:max-w-xs`, search icon, turns into a spinning loader while results load, 350ms debounce), then a muted "Filters" label with filter icon (only at `2xl`), then filter dropdowns (`sm:w-36`, first option "All <label in lowercase>"; an active filter gets `border-primary/50 text-primary`); on the right a "Clear" button (X icon + "Clear" + a small `bg-brand` count pill) when filters are active, then the Excel button. Must stay one row at 1280 px and wider.
- **Excel button**: outline button with an emerald `FileSpreadsheet` icon; the text "Excel" is hidden between `lg` and `2xl` (icon only) so filter bars fit; `aria-label="Excel"`. It is a plain `<a download>` link.
- **Print button**: outline button with primary `Printer` icon, opens in a new tab; icon-only variant uses the row action style.
- Ledger has a segmented switch (`rounded-lg bg-muted p-0.5`, active segment `bg-background shadow-sm font-medium`) for Clients / Suppliers; Ageing has the same for "Clients (receivable)" / "Suppliers (payable)"; Activity log uses it for All / Edits & deletes / Logins.
- Settings and Returns pages use underline tabs: `-mb-px border-b-2 px-3 py-2 text-sm`, active `border-primary font-medium text-foreground`, the tab row `flex flex-wrap gap-x-1 border-b` (wraps on phones, never a scrollbar).

## 9. Tables, pagination and phone card layout

- Every list shows **50 rows per page**. Pagination under the table: "Showing **51-100** of **387**" on the left, on the right Prev / numbered pages / Next. Pages shown: first, last, current ±1 with "…" gaps. Buttons `h-8 min-w-8 rounded-lg border px-2.5`, current page `bg-brand text-white`, Prev/Next text hidden on phones (chevrons only), disabled ends at 40% opacity. Page links keep all other URL params and drop `edit`; `scroll={false}`.
- Numbers right-aligned with `tabular-nums`. Item lists inside cells: item name then muted small "398 Mtr × ₹72.40" (rates always with paise).
- Columns hidden on smaller screens (still in Excel/print): Incoming: Freight and Bill/Vehicle hidden below `xl`, Entered by below `2xl`. Outgoing: Challan below `xl`, Entered by below `2xl`. Payments: Terms and Reference below `xl`, Entered by below `2xl`. Expenses: Note below `xl`, Entered by below `2xl`. Ledger: Phone and Returns below `xl`. Ageing: Credit days and Not due below `xl`. Returns: Against/reason below `xl`. Adjustments: Note below `lg`, Entered by below `xl`. Stock: Returns/adj. below `lg`.
- Empty state rows: one cell spanning all columns, centered muted text like "No deliveries match." with `py-10`.
- **Phone card layout (below 768px)**: every table becomes a stack of cards, no sideways scrolling. CSS: thead hidden; table/tbody/tfoot/tr `display:block`; each `tr` is a card (`margin-bottom .625rem; padding .375rem .75rem; border 1px solid var(--border); border-radius .875rem; background: color-mix(in oklch, var(--card) 70%, var(--muted))`, tfoot rows `var(--secondary)`); each visible `td` (`td:not(.hidden)`) is `display:flex; justify-content:space-between; gap .75rem; padding .3rem 0; white-space normal; text-align right`, separated by a dashed top border; `td[data-label]::before { content: attr(data-label); color: muted; font-size .75rem; text-align left }`; cells without a label (row actions) align right; `td[colspan]` centered; empty unlabeled cells hidden. A small client component `TableLabels` (mounted once in the app layout) copies each table's header texts into `data-label` on matching cells (respecting colSpan) and re-runs on DOM changes (MutationObserver, batched with requestAnimationFrame). `TableCell` has `suppressHydrationWarning` because the label can land before React hydrates a streamed row.

## 10. Cards, KPI tiles and dashboard pieces

- **Panel**: shadcn Card with title, optional description and an optional action in the header corner.
- **Side-by-side panels** use `items-start` so cards never stretch to equal height (no empty space). Two-column layouts only switch on when the content fits: Staff list + payments `2xl:grid-cols-2`; P&L statement + monthly breakdown `xl:grid-cols-2`; Payments donuts `lg:grid-cols-2`; dashboard rows `lg:grid-cols-3` (big chart spans 2).
- **KPI tile**: small card (`size="sm"`), `relative overflow-hidden`, hover shadow. A `h-1` accent bar across the top in the tile's color `bg-(--kpi-c)`, and a soft corner glow drawn with a gradient (NOT a blur filter): `absolute inset-0 bg-[radial-gradient(9rem_6rem_at_100%_0%,color-mix(in_oklch,var(--kpi-c)_13%,transparent),transparent_70%)]`. Label row: optional icon in a `size-6 rounded-md bg-(--kpi-c)/15 text-(--kpi-c)` chip, label truncated. Value `text-lg sm:text-xl font-semibold tracking-tight tabular-nums`. Optional sub text `text-xs muted`. Tone `bad` = red text (losses only), `warn` = amber text.
- **KPI color by meaning** (`accent` prop sets `--kpi-c: var(--acc-<name>)` inline): Sales blue; Purchases amber; Expenses + Staff orange; Net profit and Gross profit **green when ≥ 0, red only when negative**; Cash received sky; Cash paid out indigo; Pending from clients amber; Stock value violet; Payments page: Received sky, Paid indigo, Net cash flow green/red by sign, Cheques not cleared amber; P&L page: Sales blue, Expenses orange; Returns "Change to profit" green/red by sign. Tiles without an accent cycle `--kpi-1..4` by position (blue, emerald, amber, violet).
- **Change badge** under a KPI value: pill `rounded-full px-1.5 py-0.5 font-semibold tabular-nums` with ▲ or ▼ and the % (one decimal, ">999" if huge), followed by muted text "vs previous N days". Favorable change: `bg-emerald-500/12 text-emerald-700` (dark `text-emerald-400`). Unfavorable change: **amber** `bg-amber-500/15 text-amber-700` (never red). No change: muted "•". No previous data: muted "No data for previous period". Screen-reader text "Up"/"Down"/"No change".
- **Today strip** (dashboard): solid card `rounded-2xl border bg-card p-3 shadow-sm shadow-primary/5`, heading "Today" with a pulsing emerald dot (ping animation). Five tiles in `grid-cols-2 sm:grid-cols-3 lg:grid-cols-5`, each `rounded-xl border px-3 py-2.5` with a tinted background and border in its own color and a `size-9 rounded-lg` icon chip: Sales today (sky, `ArrowUpFromLine`), Deliveries (violet, `Truck`), Cash in (emerald, `Wallet`), Cash out (indigo, `WalletMinimal`), Expenses (amber, `Receipt`). Tile tint `bg-<color>-500/8 border-<color>-500/20`, chip `bg-<color>-500/15 text-<color>-600` (dark `-400`/`-300`).
- **Needs attention** row (dashboard): three link tiles `sm:grid-cols-3`, each `rounded-xl border px-3 py-2.5` with icon chip, muted label, bold value and a chevron that nudges right on hover. Amber style when there is something to act on (`border-amber-500/30 bg-amber-500/8`), emerald when "None". Tiles: Cheques not cleared (`Banknote`, "2 · ₹2,23,500", links to /payments?cheque=PENDING), Dues overdue 30+ days (`Hourglass`, "₹19,456 · 1 client", links to /ageing), Items low on stock (`AlertTriangle`, count, links to /stock).
- **BarList** (compact ranked list, used for "Top pending payments" on the dashboard and top balances on the ledger): each row = rank number (muted, w-4), name (link, truncated), compact amount (e.g. ₹3.2L) on the right, and below it a `h-1.5 rounded-full bg-muted` track with a colored fill whose width is the value relative to the max (minimum 3%). Row has a title tooltip with the full amount. Never use a chart with axis labels for this (names wrapped and got cut).
- Low stock list on the dashboard: small bordered rows with an amber warning icon, item name and "N unit left".
- Ageing page bucket chips: Not due (emerald), 1-30 (amber), 31-60 (orange-400), 61-90 (orange-600), 90+ (red-700, the only red). A single stacked horizontal bar `h-4 rounded-full` split by bucket share (2px card-colored separators) with a legend; numbers in the table colored by bucket, zeros shown as a faint "-".
- Cheque status badge: small pill `text-[11px] font-semibold`: Not cleared amber, Cleared emerald, Bounced rose. Bounced amounts are struck through and muted.
- Returns direction badges: "↩ From client" (secondary) and "↪ To supplier" (outline). Statement badges: Bill (outline), Payment (secondary), Return (violet tint), Bounced (destructive).
- Stock adjustment quantities: negative in rose with "-3 Kg", positive in emerald with "+".

## 11. Dialogs and forms

- "New" actions open a **Dialog** from a button with a Plus icon ("New entry", "Received", "Paid", "Client return", "Supplier return", "Adjustment", "Staff", "Payment", "Item", "Client", "Supplier", "User"). Dialog width `sm:max-w-lg`, or `sm:max-w-2xl` for multi-item forms. Body grid `grid-cols-1 sm:grid-cols-2 gap-4`, scrolls inside at `max-h-[65vh]`. Footer: Cancel (outline) + Save (brand) on a `bg-muted/50` strip. Pending: "Saving…". Errors shown in red under the fields (`role="alert"`).
- **Edit** opens the same dialog pre-filled, driven by the URL `?edit=<id>` (one dialog per page, not one per row); title "Edit …", button "Save changes"; closing or saving removes `edit` from the URL without scrolling.
- Forms never clear on a validation error (React 19 resets `<form action>` forms automatically, so submit through `onSubmit` + `startTransition` and reset only on success).
- Field label above input; required fields show an asterisk in **primary (violet)**, not red. Hints `text-xs muted`.
- Cheque details in the payment form are grouped in a dashed fieldset: legend "Paid by cheque? (fill to track clearing)", fields Cheque no., Cheque date, Bank (3 columns on sm+).
- **Line items editor** (purchases, deliveries, returns): heading "Items*" with a row counter; desktop column headings Item / Quantity / Rate (₹) / Amount; each row = item dropdown (placeholder "Choose item…"), quantity input with the item's unit shown inside on the right, rate input, live line amount (with paise), remove button (trash). On phones each row is a small card (`rounded-xl border bg-muted/30 p-2.5`, item full width, amount labeled "Amount:"). Under the rows: "+ Add item" outline button on the left; on the right a summary box `rounded-xl bg-secondary/60 px-4 py-2.5` showing Items, Freight (purchases only) and a bold **Total** in primary color. Freight input below (purchases only).
- Inline add form (Settings lists): input + secondary "Add" button in one row, error in small red text.

## 12. Charts

- Recharts wrappers: `LineTrend`, `BarTrend` (vertical or horizontal, optionally stacked, optional per-row color field), `Donut`, plus the HTML `BarList`.
- All charts: `isAnimationActive={false}`; `ResponsiveContainer` with `debounce={320}` (charts redraw once after the sidebar animation, not every frame).
- Axes: muted color, 12px, no tick lines, no axis lines; currency ticks compact (₹4.5L, ₹80K). Grid: horizontal lines only (`stroke var(--border)`), vertical grid for horizontal bars.
- Lines: monotone, stroke 2, dots r3 with card-colored fill, active dot r5 with card-colored stroke.
- Bars: radius 4 on the data end only (top for vertical, right for horizontal), `maxBarSize 36`, `barCategoryGap 24%`, `barGap 2`. Stacked bars: segments separated by a 1px card-colored stroke, rounded corners only on the last series.
- Tooltip box: `rounded-lg border bg-popover px-3 py-2 text-xs shadow-md`, title then rows with a colored square, name and right-aligned value; stacked charts add a "Total" row. Cursor: dashed line for line charts, `fill var(--muted)` at 60% for bars.
- Legend (only when 2+ series): circle icons size 8, text in `var(--muted-foreground)` (never in the series color), 12px.
- Donut: inner radius 62%, outer 92%, padding angle 1, 2px card-colored stroke, centered "Total" + compact value; legend list below with color square, name, amount and % (max 6 slices, extra slices folded into "Other", colors by fixed settings order so a category keeps its color across filters).
- Colors in fixed order `--series-1..6`: blue, orange, aqua, yellow, magenta, green. Color follows the entity, never its rank.
- Loss bars (negative monthly profit) use `--status-critical`; low-stock bars use `--status-warning`.
- The color list must live in a plain module (not a "use client" file) because server pages read it.

## 13. Color meaning rule

- **Red only for**: negative profit (values, loss bars), negative net cash flow, bounced cheques, damaged/short stock quantities, negative stock (data error), dues 90+ days overdue, delete buttons on hover, form error messages.
- **Never red**: net profit when positive (green), balances owed to the business (normal text; advances in emerald), low stock (amber), unfavorable % changes (amber), "Cash out" tile (indigo), 61-90 day dues (deep orange), required-field asterisks (violet), the footer heart (violet).

## 14. Scrollbars

- Browser scrollbar (`html::-webkit-scrollbar` AND `body::-webkit-scrollbar`, because Chrome uses body's style when body has one): width/height 14px; track `var(--sb-track)` with `box-shadow: inset 1px 0 0 var(--sb-track-line)`; thumb `min-height 48px; border 3px solid transparent; border-radius 999px; background: var(--sb-thumb) padding-box; box-shadow: inset 0 1px 0 oklch(1 0 0 / 25%)`; hover: border 2px + `var(--sb-thumb-hover)`; active: `var(--sb-thumb-active)`.
- Inner scroll areas (`*:not(html, body)::-webkit-scrollbar`): 8px, transparent track, thumb border 2px, same gradient, hover gradient.
- No scrollbar arrow buttons; transparent corners.
- Firefox (`@supports not selector(::-webkit-scrollbar)`): html `scrollbar-width: auto; scrollbar-color: var(--sb-thumb-solid) var(--sb-track)`; others `thin`, transparent track. Never set `scrollbar-color` for Chrome (it disables the custom design).
- Tokens: light `--sb-track: oklch(0.95 0.015 285); --sb-track-line: oklch(0.9 0.02 285); --sb-thumb: linear-gradient(180deg, oklch(0.6 0.2 277), oklch(0.6 0.22 293)); --sb-thumb-hover: linear-gradient(180deg, oklch(0.53 0.23 277), oklch(0.55 0.25 293)); --sb-thumb-active: linear-gradient(180deg, oklch(0.46 0.22 277), oklch(0.48 0.24 293)); --sb-thumb-solid: oklch(0.6 0.2 280)`. Dark `--sb-track: oklch(0.18 0.035 275); --sb-track-line: oklch(1 0 0 / 7%); --sb-thumb: linear-gradient(180deg, oklch(0.5 0.17 277), oklch(0.5 0.19 293)); --sb-thumb-hover: linear-gradient(180deg, oklch(0.62 0.18 277), oklch(0.62 0.2 293)); --sb-thumb-active: linear-gradient(180deg, oklch(0.7 0.16 277), oklch(0.7 0.18 293)); --sb-thumb-solid: oklch(0.55 0.17 280)`.

## 15. Back-to-top button

- Fixed `right-4 bottom-4` (`sm:right-6 sm:bottom-6`), `z-40`, `size-12` round `bg-card shadow-lg shadow-primary/20 ring-1 ring-border`.
- Appears after scrolling 320px (fade + slide up + scale from 75%, 300ms); hidden state `pointer-events-none`, `aria-hidden`, `tabIndex -1`.
- A circular SVG progress ring (viewBox 48, radius 21, stroke 3, rotated -90°): gray track `var(--border)` and a gradient stroke (primary → brand-2) whose dash offset shows scroll progress (0-100%).
- Center: `size-8 rounded-full bg-brand text-white` with `ArrowUp`, lifts slightly on hover.
- Click: smooth scroll to top (instant with reduced motion). Scroll handling batched with requestAnimationFrame.
- Title "Back to top".

## 16. Footer (bigger)

- `mt-auto border-t border-border/70 bg-card` (solid, no blur).
- Top area `max-w-7xl py-10 gap-8`, three columns at `md` (`minmax(0,1.6fr) minmax(0,1fr) minmax(0,1fr)`), stacked on phones:
  - Brand: `size-11 rounded-xl bg-brand` logo with `BriefcaseBusiness size-5`, "Business **Manager**" `text-lg font-semibold`, "Inventory · Payments · Accounts" `text-sm muted`; paragraph `text-[15px] leading-relaxed muted`: "Goods in from suppliers, deliveries to clients, payments, expenses and staff - every rupee tracked in one place."; two pills (`rounded-full border bg-background/60 px-3 py-1 text-sm`): "Surat, Gujarat" (MapPin, primary) and "Every change is logged" (ShieldCheck, emerald).
  - Column "DAILY WORK" (`text-xs font-semibold tracking-wider uppercase`), links `text-[15px] muted hover:text-primary`, gap 2.5: Product Incoming, Product Outgoing, Payments, Expenses, Returns & adjustments.
  - Column "STOCK & ACCOUNT": Stock, My account. (Only pages every role can open.)
- Bottom strip `border-t py-4 text-sm muted`, right padding `pr-20 sm:pr-24` to leave room for the back-to-top button: "© <current year> Business Manager. All rights reserved." and "v0.4 · Made with ♥ in India" (heart `fill-primary text-primary`). The year is rendered in the browser via `useSyncExternalStore` (server snapshot empty) because `new Date()` is not allowed while prerendering.

## 17. Login page

- Full-screen, no sidebar. Three large blurred colored blobs in the background (primary/25 top-left, brand-2/25 bottom-right, sky-400/15 center-right). Theme toggle in the top-right corner.
- Centered column `max-w-sm`: `size-12 rounded-2xl bg-brand` logo with `BriefcaseBusiness size-6`, title "Business **Manager**" `text-xl font-semibold`, "Log in to continue" muted. Card with Username (autofocus, autocapitalize none) and Password fields, error in red `role="alert"`, full-width large "Log in" button ("Logging in…" while pending). Username stays filled after a wrong password.
- Bottom small footer "© <year> Business Manager · Inventory, payments & accounts".

## 18. Print sheets (challan, purchase entry, statement)

- Separate route group without the app shell. Background `bg-neutral-200/70` (dark `bg-neutral-900`), toolbar above the sheet: title on the left ("Delivery challan - print or save as PDF"), buttons "Close" (outline, closes the tab) and "Print / Save as PDF" (brand). Toolbar hidden when printing.
- Sheet: `max-w-[210mm] bg-white p-[12mm] text-[13px] text-neutral-900 shadow-xl`, always black on white even in dark mode.
- Header: business name `text-xl font-bold text-indigo-700`, address, phone · email, "GSTIN: …" if filled; right side an indigo pill with the document title in uppercase ("DELIVERY CHALLAN / INVOICE", "PURCHASE ENTRY", "ACCOUNT STATEMENT") and a small definition list (Challan no./Bill no., Date, Type, Status or Vehicle). A `border-b-2 border-indigo-600` under the header.
- Party block: bordered rounded box with small uppercase label ("BILL TO / DELIVER TO", "SUPPLIER", "CLIENT"), name, address, city, state, phone.
- Item table with `border-neutral-300` borders, header row `bg-indigo-50 text-indigo-900 uppercase text-xs`: # / Item / Quantity / Rate / Amount; footer rows: Total quantity + Subtotal, Freight (purchases), Grand total (`bg-indigo-50`, bold). All money with paise (₹28,815.20).
- "Amount in words: Rupees Fifty Four Thousand Eight Hundred Fifty Six and Eighty Eight Paise Only".
- Two signature lines ("Receiver's signature" / "For <business>" or "Received by"). Footer note from settings (deliveries).
- Statement: four summary boxes (Opening, Billed/Purchased, Received/Paid, Balance due/payable), table Date / Particulars / Debit / Credit / Balance with opening row and closing totals.
- Print CSS: `@page { size: A4; margin: 12mm }`, white background, `print-color-adjust: exact`, rows `break-inside: avoid`.

## 19. Error pages

- **404** (`not-found`): full-screen centered card `max-w-md rounded-2xl border bg-card p-6 shadow-sm`: `size-12 rounded-2xl bg-primary/12 text-primary` Compass icon, "404" small primary, "Page not found", explanation, buttons "Go to dashboard" (brand, Home icon) and "Deliveries" (outline).
- **Page error** (inside the app layout so the sidebar stays): amber `AlertTriangle` chip, "Something went wrong", "This page couldn't be loaded. Your data is safe - nothing was changed…", optional "Ref: <digest>" in mono, buttons "Try again" (calls `retry()`) and "Home".
- **Global error** (when even the root layout fails): own `<html>/<body>`, inline styles only, applies the saved theme via the same head script, "Something went wrong", "Try again" and "Go home".

## 20. Performance and smoothness rules

- No `backdrop-filter` blur anywhere except the phone top bar. No CSS `filter: blur()` decorations (use gradients).
- Charts debounced (320ms) and not animated.
- Sidebar toggle must not re-render React components (CSS-driven, tooltips always mounted).
- Fixed decorative background on its own layer.
- Row actions use the short class (section 2).
- Tables are paginated in the database (50 rows), totals computed in the database.
- Targets measured in a browser: sidebar toggle 60 fps, dialog opening above 50 fps, scrolling 60 fps, no tasks longer than 50ms.

## 21. Icons and PWA visuals

- App icon: white lucide "briefcase-business" outline (stroke 1.8, round caps) on a 135° gradient square `#4f46e5 → #7c3aed`. Generate with sharp: `public/icons/icon-192.png` (radius 42, padding 40), `public/icons/icon-512.png` (radius 112, padding 108), `public/icons/maskable-512.png` (no radius, padding 150 for the safe zone), `src/app/apple-icon.png` 180px, `src/app/icon.png` 64px. Delete the default `favicon.ico` and the starter SVGs in `public/`.
- Offline page `public/offline.html`: standalone, light/dark via `prefers-color-scheme`, centered card with the icon, "You're offline", explanation and a gradient "Try again" button.

## 22. Responsive checklist (must pass)

- Widths 390, 768, 1024, 1280, 1366, 1440: page never wider than the screen; no table wider than its card; header controls (period, dates, buttons) on one row from 768 up; filter bar on one row at 1280 and 1440; whole sidebar menu visible without scrolling at 1440×900.
- Phones: tables as cards, dialogs fit the screen, line-item rows as cards, header controls stacked neatly.
