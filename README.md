# Business Manager

A web app for a transport and trading business in **Surat, Gujarat**. Goods are moved from one place to another by trucks. Product prices are **fixed** in a price list, so the daily job is just: pick the truck, the route, the product and the quantity. The system calculates amounts, stock, balances and profit. The app tracks purchases, deliveries, stock, money received and paid (cash, online, bank, cheque; immediate, daily, monthly or partial), daily expenses, staff salaries and wages, and shows profit and loss.

This is a **template**: the exact requirements are not final, so everything that may change (incoming and outgoing types, expense categories, payment modes and terms, units, states) is editable in **Settings**, never hard-coded.

## Public website

Visitors see a presentable site before logging in: Home (`/`), Features, About, Contact, Privacy policy and Terms & legal, all with the same navbar, footer and light/dark theme. The login page matches. The app itself starts at `/dashboard`. Edit your business name, email, phone and address in `src/lib/site.ts` (or set `NEXT_PUBLIC_CONTACT_EMAIL`, `NEXT_PUBLIC_CONTACT_PHONE`, `NEXT_PUBLIC_CONTACT_WHATSAPP` and `NEXT_PUBLIC_SITE_URL`). The contact form opens the visitor's own email app; nothing is stored. The privacy and legal pages are plain-language templates: have them reviewed before relying on them.

## Panels

| Panel | What it does |
|---|---|
| Dashboard | Today strip, needs-attention row, 8 KPIs with comparison to the previous period, charts, top pending payments |
| Product Incoming | Purchase bills from suppliers with multiple items and freight |
| Product Outgoing | Delivery challans / invoices to clients with multiple items |
| Trucks | Every purchase and delivery is linked to a truck and a route; trips, goods moved and value per truck, top routes |
| Stock | Live stock per item (incoming - outgoing, plus returns and adjustments) |
| Payments | Money received and paid, cheque tracking, breakdown by mode and terms |
| Expenses | Daily running costs by category |
| Returns & adjustments | Client and supplier returns, damaged / short / excess stock |
| Daily summary | One page per day or month: sales, purchases, trips with truck and driver, expenses, cash. Print / save as PDF |
| Ledger (Khata) | What every client owes and what you owe every supplier, with statements |
| Dues ageing | Unpaid bills by age (Not due, 1-30, 31-60, 61-90, 90+) |
| Staff | Staff members, salaries, wages, advances, bonuses |
| Profit & Loss | Statement, monthly breakdown, charts |
| Activity log | Who changed what and when, with old and new values |
| Settings | Business details, lists, items, clients, suppliers, users |

## Everyday features

- **Search and filters** on every list. Filters live in the URL, so a filtered page can be bookmarked or shared.
- **Pagination**: 50 rows per page, done in the database.
- **Excel export** of every list and report, using the same filters as the page.
- **Print / Save as PDF** for delivery challans, purchase entries and account statements.
- **Cheque tracking**: cheques start as "Not cleared"; the owner marks them Cleared or Bounced. A bounced cheque never counts anywhere (ledger, cash totals, ageing).
- **WhatsApp reminders**: free click-to-chat links with an editable message (placeholders `{name} {amount} {overdue} {business} {date}`).
- **Needs attention** row on the dashboard: cheques not cleared, dues overdue 30+ days, items low on stock.
- **Friendly error pages** (404, page error, global error).
- **PWA**: installable on phone and desktop, with an offline page.
- Light and dark theme, collapsible sidebar (Ctrl+B), phone-friendly card tables.

## Login and roles

There is no public sign-up. The owner creates users in Settings, Users.

| Permission | Owner | Staff |
|---|---|---|
| Add incoming, outgoing, payments, expenses, returns, stock adjustments | yes | yes |
| See Stock, Incoming, Outgoing, Payments, Expenses, Returns | yes | yes |
| Edit or delete any entry | yes | no |
| Mark cheques cleared / bounced | yes | no |
| Dashboard, Ledger, Dues ageing, Staff, Profit & Loss, Activity log, Settings, Users | yes | no |
| Excel export | all | incoming, outgoing, payments, expenses, stock, returns, adjustments |

Default logins from the seed (change them!):

- owner / `owner@1234`
- staff / `staff@1234`

Security notes:

- Passwords are hashed with `scrypt` (N 32768, r 8, p 1, random salt) and compared in constant time. A new password needs 10+ characters with letters and numbers, must not be a common password and must not contain the username.
- Sessions are random 32-byte tokens in an httpOnly cookie (`bms_session`, 30 days). The database stores only the SHA-256 of the token.
- 5 wrong passwords lock a username for 15 minutes (25 per network address). The counters live in the database, so this works on every server.
- Login never says whether the username or the password was wrong; a missing user costs the same time as a wrong password.
- The login redirect (`?next=`) only accepts local paths.
- Every page and every server action checks the user on the server. The proxy (`src/proxy.ts`) is only an optimistic redirect.
- In production the cookie is `secure`, so **HTTPS is required**. For local production testing over http set `INSECURE_COOKIES=1`.

## Security measures

- **Headers on every response:** Content-Security-Policy (own origin only, no framing, no plugins), `X-Frame-Options: DENY`, `nosniff`, HSTS, strict Referrer-Policy, Permissions-Policy (camera, microphone, location off), cross-origin isolation. No `X-Powered-By`.
- **Cookie:** httpOnly, SameSite Lax, Secure and `__Host-` prefixed in production. Expired sessions are cleaned up and each user keeps at most 10.
- **Server actions** check the user and the role before doing anything, validate and limit every field (length, size, ids, dates, row count) and run in a transaction. Next.js rejects cross-site form posts.
- **Database:** all queries go through Prisma (parameterised), money is exact decimal, every change is written to the activity log. Use TLS (`sslmode=require`) with Neon.
- **Output:** React escapes everything; Excel exports neutralise text that starts with `= + - @` so it can never run as a formula.
- **Safety rails:** the seed refuses to run on a remote database unless `CONFIRM_SEED=yes`; `npm run db:clean` needs `CONFIRM_CLEAN=yes`.
- **Dependencies:** `npm audit` is clean; the Prisma CLI is a dev dependency only. Run `npm audit` regularly.
- Search engines are told to stay away (`robots.txt`, `noindex`).

## Tech stack

Next.js 16.4.6 (App Router, Cache Components, Turbopack), React 19.3, TypeScript, Tailwind CSS 4.3, shadcn/ui on Base UI, lucide-react, Recharts, Prisma 7.10 with PostgreSQL (Neon, `@prisma/adapter-pg`), ExcelJS, Vitest and Playwright.

## Fixed prices

Every item has a **selling price** and a **purchase price** (Settings, Items). Daily entries fill the price in automatically and the field is locked, so nobody types a wrong rate. Staff entries always use the current price list on the server too. Only the owner changes the price list. Old entries keep the price they were saved with.

## Getting started (Neon)

1. Create a project at https://neon.tech and open **Connection details**.
2. Copy `.env.example` to `.env` and paste both strings: `DATABASE_URL` (the **pooled** one, host contains `-pooler`) and `DIRECT_URL` (the **direct** one, used by migrations). Keep `?sslmode=require`.
3. Run:

```bash
npm install
npx prisma migrate deploy
npm run db:seed      # optional: dummy data and the demo logins
npm run dev
```

The seed wipes business data every time it runs, so never run it on a database with real entries. For real use, run it once to get the owner login, add your own users in Settings, delete the demo data from the database and change the passwords.

For the end-to-end tests set `TEST_DATABASE_URL` to a throw-away database (for example a Neon branch): the seed wipes its business data on every run.

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build and server |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript check |
| `npm test` | Unit tests (Vitest) |
| `npm run test:e2e` | Build, then end-to-end tests (Playwright, installed Chrome, port 3200, seeded `TEST_DATABASE_URL` database) |
| `npm run test:all` | Unit tests, build and end-to-end tests |
| `npm run db:migrate` | Create / apply a migration in development |
| `npm run db:seed` | Fill the database with dummy data (remote databases need `CONFIRM_SEED=yes`) |
| `npm run db:clean` | Remove all demo data, keep users (needs `CONFIRM_CLEAN=yes`) |
| `npm run db:reset` | Reset the database and seed it |

## How the numbers are calculated

- **Stock** per item = incoming qty - outgoing qty + client returns - supplier returns + adjustments (signed). Stock is never edited by hand. Value uses the average purchase rate.
- **Document amount** (purchase, delivery, return) = sum of its lines, always recomputed on the server, exact to the paise (quantity x rate in integer arithmetic).
- **Client balance** = opening + deliveries - payments received (not bounced) - client returns.
- **Supplier balance** = opening + purchases (including freight) - payments made (not bounced) - supplier returns.
- **Ageing**: all payments and returns pay off the oldest bills first (FIFO). What is left of each bill is aged by (days since the bill date - the party's credit days). The opening balance counts as the oldest bill.
- **Net profit** = sales - purchases (including freight) - expenses - staff. Returns reduce sales or purchases. This is a purchase-basis profit; it can be switched to cost-of-goods-sold once the client confirms.
- **Stock adjustments** (damage, shortage, excess, count correction) change stock only. They never change money or profit.
- Default date range is the last 6 months including the current month.

## Project layout

```
prisma/            schema, migrations, seed
src/proxy.ts       optimistic login redirect
src/app/           pages (app) with the shell, login, print, export, error pages, server actions
src/components/    ui (shadcn), charts, forms, layout, print
src/lib/           db, auth, queries, money maths, filters, pagination, excel, whatsapp
public/            service worker, offline page, icons
tests/unit         Vitest
tests/e2e          Playwright
scripts/           test server, icon generator, helpers
```

## Not built yet

- GST invoices (a GSTIN field and an invoice footer exist, tax calculation does not).
- Password reset by SMS or email (an owner can reset any password in Settings, Users).
