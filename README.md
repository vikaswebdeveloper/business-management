# Business Manager

Business management for small Indian businesses, sold as a subscription. A customer signs up, buys a plan and runs one or more **separate businesses** in it: each business has its own clients, items, entries, reports and logins. It is general business management: sales and orders, purchases, stock, payments, expenses, staff and accounts. A business is one of three types (**General business**, **Shop or retail**, **Transport or distribution**). The type only sets sensible starting lists; the one real switch is **Record trips** (Settings, Business), which adds vehicle, driver and route to purchases and sales plus a Trips page. It starts on for transport businesses and off for the rest. Product prices live in one price list, so the daily job is just picking the product and the quantity; the system calculates amounts, stock, balances and profit. A new business sees a **Get started** checklist on its dashboard until the first steps are done.

Lists that may differ between businesses (purchase and sale types, expense categories, payment modes and terms, units, states, places) are editable in **Settings**, never hard-coded.

## Public website

Home, Features, Pricing, Getting started, Help, About, Security, Support (with a "Write to us" form), Privacy and Terms, plus Sign up, Log in, Forgot password. Edit the contact details in `src/lib/site.ts` (or `NEXT_PUBLIC_CONTACT_EMAIL`, `NEXT_PUBLIC_CONTACT_PHONE`, `NEXT_PUBLIC_CONTACT_WHATSAPP`). The privacy and legal pages are plain-language templates: have them reviewed, and add refund and cancellation terms, before taking real payments.

## Panels

Inside a business (the menu has up to 12 entries in four groups: Overview, Buy and sell, Products, People and accounts; pages that belong together are tabs of one entry). The URLs keep their original names (`/outgoing` is Sales, `/incoming` is Purchases, `/ledger` is Clients & suppliers, `/routes` is Trips).

| Menu entry | Tabs and what they do |
|---|---|
| Dashboard | Overview (today strip, needs attention, KPIs, charts) and Daily summary (one day or month, print / PDF) |
| Sales | Sales and orders with several items; tabs All sales and Pending orders; print invoice / challan |
| Purchases | Purchase bills from suppliers, with freight |
| Payments | Money received and paid, cheque tracking |
| Expenses | Daily running costs by category |
| Returns | Client and supplier returns, stock adjustments |
| Products & stock | Stock (live, calculated) and Price list (selling prices, share on WhatsApp) |
| Trips | Trips per route, vehicle and place (only when Record trips is on) |
| Clients & suppliers | Balances (khata) with statements, add a client or supplier, and Dues ageing |
| Profit & Loss | Statement, monthly breakdown, charts |
| Staff | Created by the administrator or the business owner | Add entries inside one business; no reports, edits or settings |
| Settings | Business details, lists, items, clients, suppliers, users, and the Activity log |

For the administrator: **Businesses** (create, rename, open, switch on or off) and **Billing** (plan, renewal, payments).
For the platform owner: **Customers** (plans, suspend, set a plan by hand, free days, password reset email, private note, and per customer the emails the service sent them and the messages they sent), **Payments**, **Messages** (from the Support page) and **Emails** (every email sent: address, kind and result, never the message, because it can hold one-time links). The platform owner never sees a customer's business records: clients, items, entries and reports are not readable from any platform page, and the platform login cannot open business pages or exports.

## Everyday features

- **Search and filters** on every list. Filters live in the URL, so a filtered page can be bookmarked or shared.
- **Pagination**: 50 rows per page, done in the database.
- **Excel export** of every list and report, using the same filters as the page.
- **Print / Save as PDF** for invoices / delivery challans, purchase entries and account statements.
- **Cheque tracking**: cheques start as "Not cleared"; the owner marks them Cleared or Bounced. A bounced cheque never counts anywhere (ledger, cash totals, ageing).
- **WhatsApp reminders**: free click-to-chat links with an editable message (placeholders `{name} {amount} {overdue} {business} {date}`).
- **Needs attention** row on the dashboard: cheques not cleared, dues overdue 30+ days, items low on stock.
- **Friendly error pages** (404, page error, global error).
- **PWA**: installable on phone and desktop, with an offline page.
- Light and dark theme, collapsible sidebar (Ctrl+B), phone-friendly card tables.

## Accounts, roles and plans

| Role | Who | Can do |
|---|---|---|
| Platform owner | You, running the service | See every customer, their plan and payments; change plans by hand; suspend customers; answer messages. Never sees a customer's business records |
| Administrator | The customer who signs up and pays | Create businesses within the plan limit, give each its own owner login, open and switch between all of them, Billing |
| Business owner | Created by the administrator (with the business, or later with **Manage logins** on the business card) | Everything inside one business, including its logins |
| Staff | Created by the business owner | Add entries inside one business; no reports, edits or settings |

- **Sign up** needs name, company, email (the login name), password and acceptance of the terms. The email must be confirmed through a one-time link (24 hours) before the first login. Forgot password sends a one-time link (1 hour). Every login is an email address, including business logins: the administrator or owner types the person's email when creating the login (Settings, Users), and that person can then use Forgot password. A business login opens only the business it was created in; only the administrator can switch between businesses.
- **Plans** (prices in `src/lib/plans.ts`, never taken from the browser): 1 business for ₹500 a month or ₹5,000 a year, up to 5 businesses for ₹2,000 a month or ₹20,000 a year, custom plans set by the platform owner. Time bought is added after the current end date. A smaller plan cannot be bought while a bigger one runs.
- **When a plan ends**: for 7 days everything can be viewed but nothing can be changed (enforced in the data layer). After that business logins are closed and the administrator can only open Billing. Nothing is ever deleted.
- **Payments** go through Razorpay: the server creates the order, Checkout takes the money, and the plan starts only after the server checks Razorpay's signature. A webhook (`/api/razorpay/webhook`, event `payment.captured`) is the safety net if the browser closes; repeated events change nothing.

**Public demo account**: the login page shows a shared demo login (`demo@gmail.com`, set in `src/lib/demo.ts` or with `NEXT_PUBLIC_DEMO_EMAIL` / `NEXT_PUBLIC_DEMO_PASSWORD`) with a "Log in to the demo" button. It is an administrator on a 1-business plan with one general business full of sample data. Because everyone knows its password, it is protected: its password cannot be changed or reset, wrong passwords never lock it (the per-network limit still applies), it cannot pay, and its business cannot be renamed or switched off. Anyone can still add or delete entries in it. Every week (Monday 2:00 am India time) Vercel calls `/api/cron/reset-demo` with `CRON_SECRET`, which puts the demo back to its starting state with fresh sample data dated up to that day (`vercel.json`). Run it by hand with `npm run db:reset-demo`.

Demo logins from the seed (local and test databases only):

| Login | Password | Role |
|---|---|---|
| platform | `platform@1234` | Platform owner |
| admin | `admin@1234` | Administrator of "Demo Traders" (transport and shop business) |
| owner / staff | `owner@1234` / `staff@1234` | Transport business |
| shopowner / shopstaff | `shop@12345` | Shop business |
| graceadmin, graceowner / lockedadmin, lockedowner | `lapsed@12345` | Customers whose plan ended 3 / 30 days ago |

Login security:

- Passwords are hashed with `scrypt` (N 32768, r 8, p 1, random salt) and compared in constant time. A new password needs 10+ characters with letters and numbers, must not be common and must not contain the username.
- Sessions are random 32-byte tokens in an httpOnly cookie; the database stores only their SHA-256. Sessions last 30 days, the platform owner's 12 hours. Changing or resetting a password, switching a user off and suspending a customer end their sessions.
- 5 wrong passwords lock a login for 15 minutes (25 per network address). Sign-up, emails, messages and payment starts are rate limited too. Limits use the host's own IP header (`x-vercel-forwarded-for`, `x-real-ip`) before `X-Forwarded-For`.
- Login never says whether the username or the password was wrong. Sign-up and Forgot password answer the same whether or not an account exists.
- The login redirect (`?next=`) only accepts local paths, and never crosses between the platform and the app.

## Security measures

- **Business data isolation:** every query on business data goes through a Prisma extension (`src/lib/tenant.ts`) that adds the current business to reads, updates and deletes and stamps it on creates. With no business selected the query fails instead of returning everything. Ids posted in forms are checked to belong to the current business. Integration tests (`tests/integration`) try to break this against a real database.
- **Headers on every response:** Content-Security-Policy (own origin plus Razorpay Checkout, no framing, no plugins), `X-Frame-Options: DENY`, `nosniff`, HSTS, strict Referrer-Policy, Permissions-Policy, `Cross-Origin-Opener-Policy: same-origin-allow-popups` (bank pages may open in a popup during payment). No `X-Powered-By`.
- **Cookie:** httpOnly, SameSite Lax, Secure and `__Host-` prefixed in production. Each user keeps at most 10 sessions.
- **Server actions** check the user and the role first, validate and limit every field and run in a transaction. Next.js rejects cross-site form posts.
- **Payments:** prices come from the server; payment and webhook signatures are HMAC-SHA256 checked in constant time; the paid amount must match the order; an order is applied once only.
- **Email links:** only the SHA-256 of each token is stored; tokens are single use and expire. The confirm page needs a button press, so mail scanners cannot use the link up.
- **Output:** React escapes everything; Excel exports neutralise text that starts with `= + - @`.
- **Safety rails:** the seed refuses a remote database unless `CONFIRM_SEED=yes`; `npm run db:clean` needs `CONFIRM_CLEAN=yes`.
- **Dependencies:** `npm audit --omit=dev` reports `mysql2` (only inside the Prisma CLI; the app uses PostgreSQL) and `unzipper` (only used by ExcelJS to read zip files; the app only writes them). Neither is reachable from the app. Run `npm audit` regularly.

## Tech stack

Next.js 16.4.6 (App Router, Cache Components, Turbopack), React 19.3, TypeScript, Tailwind CSS 4.3, shadcn/ui on Base UI, lucide-react, Recharts, Prisma 7.10 with PostgreSQL (Neon, `@prisma/adapter-pg`), ExcelJS, Vitest and Playwright.

## Fixed prices

Every item has a **selling price** and a **purchase price** (Settings, Items). Daily entries fill the price in automatically and the field is locked, so nobody types a wrong rate. Staff entries always use the current price list on the server too. Only the owner changes the price list. Old entries keep the price they were saved with.

## Getting started (Neon)

1. Create a project at https://neon.tech and open **Connection details**.
2. Copy `.env.example` to `.env` and fill in `DATABASE_URL` (the **pooled** string, host contains `-pooler`) and `DIRECT_URL` (the **direct** string, used by migrations). For email set `APP_URL`, `RESEND_API_KEY` and `EMAIL_FROM`; for payments the three `RAZORPAY_*` keys (start with test keys).
3. Run:

```bash
npm install
npx prisma migrate deploy
PLATFORM_USERNAME=you PLATFORM_NAME="Your Name" PLATFORM_PASSWORD='a-long-password-1' npm run db:create-platform
npm run dev
```

To start a live database from scratch with your own accounts instead, `npm run db:setup-accounts` deletes everything, then creates the platform owner, an administrator on the 5-business plan with two sample businesses, and the public demo account. It reads `SETUP_PLATFORM_EMAIL`, `SETUP_ADMIN_EMAIL` and `SETUP_PASSWORD` and needs `CONFIRM_WIPE=yes`.

`npm run db:seed` fills a database with demo customers and data. It wipes everything first, so only use it on local or test databases.

Tests: `npm test` (unit), `npm run test:integration` and `npm run test:e2e` both need `TEST_DATABASE_URL` pointing at a throw-away database, which the end-to-end tests wipe and seed. The end-to-end tests use a stand-in for Razorpay (`scripts/mock-razorpay.mjs`, port 3201) and save emails to a test outbox instead of sending them.

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build and server |
| `npm run lint` / `npm run typecheck` | ESLint / TypeScript check |
| `npm test` | Unit tests (Vitest) |
| `npm run test:integration` | Business isolation tests against `TEST_DATABASE_URL` |
| `npm run test:e2e` | Build, then end-to-end tests (Playwright, installed Chrome, ports 3200 and 3201) |
| `npm run test:all` | Unit tests, build and end-to-end tests |
| `npm run db:seed` | Demo data (remote databases need `CONFIRM_SEED=yes`) |
| `npm run db:clean` | Remove all customers and data, keep platform logins (needs `CONFIRM_CLEAN=yes`) |
| `npm run db:setup-accounts` | Wipe the database and create the platform owner, an administrator with two sample businesses and the demo account (see above) |
| `npm run db:reset-demo` | Put the public demo account back to its starting state now (also runs every week on Vercel) |
| `npm run db:create-platform` | Create a platform owner login from `PLATFORM_USERNAME`, `PLATFORM_NAME`, `PLATFORM_PASSWORD` |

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
src/lib/           db and business isolation (tenant), auth, plans, billing, email, queries, money maths, excel, whatsapp
public/            service worker, offline page, icons
tests/unit         Vitest
tests/integration  Vitest against a real database (business isolation)
tests/e2e          Playwright
scripts/           test server, icon generator, helpers
```

## Not built yet

- GST invoices for plan payments and for customers' own sales (a GSTIN field and an invoice footer exist; tax calculation does not).
- Two-step login for the platform owner (recommended before launch).
- Automatic clean-up of sign-ups that never confirm their email.
- Refund and cancellation pages (Razorpay asks for them).
