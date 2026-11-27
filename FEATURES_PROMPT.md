# Prompt 2 of 2: FEATURES (what the app does, data, rules, pages, tests)

Paste this prompt together with `DESIGN_PROMPT.md`. Build everything below exactly; do not simplify, skip, merge or "improve" anything. Where this prompt names a file, create that file.

---

## 0. The business (why this app exists)

The client's requirement (Hinglish, as given): "2 states se maal aata hai, uska data store karna. Then Surat se clients ko deliver hota hai, uska data maintain karna. Daily ka kharcha, staff ka charges, har paise ka dhyan rakhna, and payment cash, daily, monthly kaise bhi aa sakti hai, to uska data fully maintain rakhna hai."

Meaning: a trading / distribution business in **Surat (Gujarat)**. Goods come in from suppliers in two other states (dummy data uses Rajasthan and Maharashtra), are stored in the Surat godown and delivered to clients in Surat. Track purchases, deliveries, stock, money received and paid (cash / online / bank / cheque; immediate / daily / monthly / partial), daily expenses, staff salaries and wages, every rupee, profit and loss. The exact requirements are not final, so everything that might change (types, categories, payment modes and terms, units, states) is editable in Settings, never hard-coded.

Name in UI: **Business Manager**. Never use em dashes or en dashes anywhere; only "-".

## 1. Stack and setup (exact versions)

- Node 22. Next.js **16.4.6** (App Router, TypeScript, Turbopack, `src/` dir, alias `@/*`), React **19.3.0**.
- Create: `npx create-next-app@16.4.6 <tmp> --ts --tailwind --eslint --app --src-dir --import-alias "@/*" --use-npm --yes`, then move files into the project folder. The folder name has spaces, so set `"name": "business-management-system"` in package.json.
- `next.config.ts`: `cacheComponents: true`, `partialPrefetching: true`, turbopack rule for `*.css` with `@tailwindcss/turbopack`.
- Tailwind **4.3.3**, shadcn CLI **4.23.1** (`npx shadcn@4.23.1 init -d --no-monorepo`, preset base-nova), `@base-ui/react`, `lucide-react`, `class-variance-authority`, `cn`, `tw-animate-css`.
- Prisma **7.10.1** (NOT the 8.x release candidate that npm "latest" points to): `prisma`, `@prisma/client`, `@prisma/adapter-better-sqlite3`, `better-sqlite3@^12`, `@types/better-sqlite3`, `dotenv`. Generator `prisma-client` with output `../src/generated/prisma`. Config file `prisma.config.ts` (`import "dotenv/config"`, schema path, migrations path, `seed: "tsx prisma/seed.ts"`, datasource url from `DATABASE_URL`). `.env`: `DATABASE_URL="file:./prisma/dev.db"`.
- Others: `recharts@3.11.1`, `date-fns@4`, `exceljs@4.4.0`, `server-only`, dev: `tsx`, `vitest@5.1.2`, `@types/node@^22`, `@playwright/test@1.65.1`.
- `package.json` scripts: `dev`, `build`, `start`, `lint` (`eslint`), `postinstall` (`prisma generate`), `db:migrate` (`prisma migrate dev`), `db:seed` (`tsx prisma/seed.ts`), `db:reset` (`prisma migrate reset --force && tsx prisma/seed.ts`), `typecheck` (`tsc --noEmit`), `test` (`vitest run`), `test:e2e` (`next build && playwright test`), `test:all` (`vitest run && next build && playwright test`).
- `.gitignore` adds: `/src/generated/prisma`, `/prisma/*.db`, `/prisma/*.db-journal`, `/prisma/test.db*`, `/.playwright/`, `/tests/e2e/.auth/`.
- `src/lib/db.ts`: `import "server-only"`; Prisma client created with `new PrismaBetterSqlite3({ url: process.env.DATABASE_URL ?? "file:./prisma/dev.db" })`, cached on `globalThis` in development.

## 2. Framework rules that MUST be followed (each one caused a real bug)

1. With Cache Components, every page renders a static shell plus a `<Suspense fallback={<Loading/>}>` around an async content component. Inside the content component call `await connection()` (from `next/server`) before any database read or `new Date()`. Helper `requestRange(searchParams)` does `connection()`, awaits searchParams and returns `{ sp, range, from, to }`; helper `fresh()` just calls `connection()`.
2. `getCurrentUser()` must also call `await connection()` first (it compares with the current time).
3. Client hooks like `usePathname()` must be inside `<Suspense>`; the layout renders a static `Sidebar`/`MobileNav` as fallback and the live ones (with user + pathname) inside Suspense.
4. Never call `new Date()` in a component that prerenders, even a client component. The footer year uses `useSyncExternalStore(noop, () => new Date().getFullYear(), () => null)`.
5. Never import plain values (arrays, strings) from a `"use client"` file into a server file: the server receives a reference, not the value (charts rendered black, the theme script broke). Keep shared constants in plain modules (`src/lib/chart-colors.ts`, `src/lib/theme-script.ts`).
6. Functions cannot be passed from server to client components; pass data (e.g. a row field name for a color override, not a callback).
7. `params` and `searchParams` are Promises; use the generated `PageProps<"/route">`, `LayoutProps<"/">`, `RouteContext<"/export/[kind]">` types.
8. Next 16 renamed middleware to **`src/proxy.ts`** (export `proxy`).
9. React 19 resets `<form action={...}>` forms after every submit, even on validation errors. Use a hook `useFormAction(action, onSuccess)` that calls the server action from `onSubmit` with `preventDefault` + `startTransition`, keeps fields on error, and only resets/closes on success.
10. Prisma `Decimal` values cannot be passed to client components; convert to numbers/strings first.
11. Auth checks inside server actions happen BEFORE any try/catch, because `redirect()` throws.
12. Tables get `suppressHydrationWarning` on cells (phone labels added after hydration).
13. When a sidebar or component changes, keep wrappers mounted (toggle with props/CSS) or animations break.

## 3. Data model (`prisma/schema.prisma`, SQLite now, PostgreSQL later)

Money is always `Decimal` (never float). Use this schema exactly:

```prisma
generator client {
  provider = "prisma-client"
  output   = "../src/generated/prisma"
}
datasource db {
  provider = "sqlite"
}

// kind: UNIT | INCOMING_TYPE | OUTGOING_TYPE | EXPENSE_CATEGORY | PAYMENT_MODE | PAYMENT_TERM | STATE
model Option {
  id        Int      @id @default(autoincrement())
  kind      String
  name      String
  active    Boolean  @default(true)
  sortOrder Int      @default(0)
  createdAt DateTime @default(now())
  incomingTypes    Incoming[]     @relation("IncomingType")
  outgoingTypes    Outgoing[]     @relation("OutgoingType")
  expenseCategory  Expense[]      @relation("ExpenseCategory")
  expenseMode      Expense[]      @relation("ExpenseMode")
  paymentMode      Payment[]      @relation("PaymentMode")
  paymentTerm      Payment[]      @relation("PaymentTerm")
  staffPaymentMode StaffPayment[] @relation("StaffPaymentMode")
  @@unique([kind, name])
}

model Item {
  id            Int      @id @default(autoincrement())
  name          String   @unique
  unit          String   @default("Pcs")
  defaultRate   Decimal  @default(0)   // default selling rate
  lowStockLevel Decimal  @default(0)   // 0 = no alert
  active        Boolean  @default(true)
  createdAt     DateTime @default(now())
  incomingLines    IncomingLine[]
  outgoingLines    OutgoingLine[]
  returnLines      ReturnLine[]
  stockAdjustments StockAdjustment[]
}

// type: SUPPLIER | CLIENT
model Party {
  id             Int      @id @default(autoincrement())
  type           String
  name           String
  phone          String?
  city           String?
  state          String?
  address        String?
  openingBalance Decimal  @default(0)
  creditDays     Int      @default(30) // bills are due this many days after the bill date
  active         Boolean  @default(true)
  createdAt      DateTime @default(now())
  incoming Incoming[]
  outgoing Outgoing[]
  payments Payment[]
  returns  ReturnDoc[]
  @@index([type])
}

// wageType: MONTHLY | DAILY
model Staff {
  id         Int      @id @default(autoincrement())
  name       String
  phone      String?
  role       String?
  wageType   String   @default("MONTHLY")
  wageAmount Decimal  @default(0)
  joinDate   DateTime @default(now())
  active     Boolean  @default(true)
  createdAt  DateTime @default(now())
  payments StaffPayment[]
}

// Purchase document (bill) from a supplier; amount = sum of lines
model Incoming {
  id          Int      @id @default(autoincrement())
  date        DateTime
  partyId     Int
  typeId      Int?
  amount      Decimal  @default(0)
  freight     Decimal  @default(0)
  vehicleNo   String?
  billNo      String?
  note        String?
  createdById Int?
  createdAt   DateTime @default(now())
  party     Party          @relation(fields: [partyId], references: [id])
  type      Option?        @relation("IncomingType", fields: [typeId], references: [id])
  createdBy User?          @relation("IncomingCreatedBy", fields: [createdById], references: [id])
  lines     IncomingLine[]
  @@index([date])
  @@index([partyId])
}
model IncomingLine {
  id         Int     @id @default(autoincrement())
  incomingId Int
  itemId     Int
  quantity   Decimal
  rate       Decimal
  amount     Decimal
  incoming Incoming @relation(fields: [incomingId], references: [id], onDelete: Cascade)
  item     Item     @relation(fields: [itemId], references: [id])
  @@index([incomingId])
  @@index([itemId])
}

// Delivery challan / invoice to a client; status PENDING | DELIVERED
model Outgoing {
  id          Int      @id @default(autoincrement())
  date        DateTime
  partyId     Int
  typeId      Int?
  amount      Decimal  @default(0)
  challanNo   String?
  status      String   @default("DELIVERED")
  note        String?
  createdById Int?
  createdAt   DateTime @default(now())
  party     Party          @relation(fields: [partyId], references: [id])
  type      Option?        @relation("OutgoingType", fields: [typeId], references: [id])
  createdBy User?          @relation("OutgoingCreatedBy", fields: [createdById], references: [id])
  lines     OutgoingLine[]
  @@index([date])
  @@index([partyId])
}
model OutgoingLine {
  id         Int     @id @default(autoincrement())
  outgoingId Int
  itemId     Int
  quantity   Decimal
  rate       Decimal
  amount     Decimal
  outgoing Outgoing @relation(fields: [outgoingId], references: [id], onDelete: Cascade)
  item     Item     @relation(fields: [itemId], references: [id])
  @@index([outgoingId])
  @@index([itemId])
}

// direction IN (received from client) | OUT (paid to supplier)
// chequeStatus "" (not a cheque) | PENDING | CLEARED | BOUNCED ; BOUNCED never counts anywhere
model Payment {
  id           Int       @id @default(autoincrement())
  date         DateTime
  direction    String
  partyId      Int
  amount       Decimal
  modeId       Int?
  termId       Int?
  reference    String?
  chequeNo     String?
  chequeDate   DateTime?
  bankName     String?
  chequeStatus String    @default("")
  note         String?
  createdById  Int?
  createdAt    DateTime  @default(now())
  party     Party   @relation(fields: [partyId], references: [id])
  mode      Option? @relation("PaymentMode", fields: [modeId], references: [id])
  term      Option? @relation("PaymentTerm", fields: [termId], references: [id])
  createdBy User?   @relation("PaymentCreatedBy", fields: [createdById], references: [id])
  @@index([date])
  @@index([chequeStatus])
}

model Expense {
  id          Int      @id @default(autoincrement())
  date        DateTime
  categoryId  Int
  amount      Decimal
  modeId      Int?
  paidTo      String?
  note        String?
  createdById Int?
  createdAt   DateTime @default(now())
  category  Option  @relation("ExpenseCategory", fields: [categoryId], references: [id])
  mode      Option? @relation("ExpenseMode", fields: [modeId], references: [id])
  createdBy User?   @relation("ExpenseCreatedBy", fields: [createdById], references: [id])
  @@index([date])
}

// kind: SALARY | WAGE | ADVANCE | BONUS
model StaffPayment {
  id          Int      @id @default(autoincrement())
  date        DateTime
  staffId     Int
  kind        String   @default("SALARY")
  amount      Decimal
  modeId      Int?
  note        String?
  createdById Int?
  createdAt   DateTime @default(now())
  staff     Staff   @relation(fields: [staffId], references: [id])
  mode      Option? @relation("StaffPaymentMode", fields: [modeId], references: [id])
  createdBy User?   @relation("StaffPaymentCreatedBy", fields: [createdById], references: [id])
  @@index([date])
}

// role: OWNER | STAFF
model User {
  id           Int      @id @default(autoincrement())
  username     String   @unique
  name         String
  passwordHash String
  role         String   @default("STAFF")
  active       Boolean  @default(true)
  createdAt    DateTime @default(now())
  sessions Session[]
  audits   AuditLog[]
  incoming      Incoming[]        @relation("IncomingCreatedBy")
  outgoing      Outgoing[]        @relation("OutgoingCreatedBy")
  payments      Payment[]         @relation("PaymentCreatedBy")
  expenses      Expense[]         @relation("ExpenseCreatedBy")
  staffPayments StaffPayment[]    @relation("StaffPaymentCreatedBy")
  returns       ReturnDoc[]       @relation("ReturnCreatedBy")
  adjustments   StockAdjustment[] @relation("AdjustmentCreatedBy")
}

// id = SHA-256 of the random token in the cookie
model Session {
  id        String   @id
  userId    Int
  expiresAt DateTime
  createdAt DateTime @default(now())
  user User @relation(fields: [userId], references: [id], onDelete: Cascade)
  @@index([userId])
}

// action: CREATE | UPDATE | DELETE | ACTIVATE | DEACTIVATE | LOGIN | PASSWORD
model AuditLog {
  id       Int      @id @default(autoincrement())
  at       DateTime @default(now())
  userId   Int?
  action   String
  entity   String
  entityId Int?
  summary  String?
  before   String? // JSON snapshot
  after    String? // JSON snapshot
  user User? @relation(fields: [userId], references: [id])
  @@index([at])
  @@index([entity, entityId])
}

// business details: businessName, address, phone, email, gstin, invoiceFooter, whatsappTemplate
model Setting {
  key   String @id
  value String
}

// FROM_CLIENT: stock back in, client owes less, sales reduced. TO_SUPPLIER: stock out, we owe less, purchases reduced.
model ReturnDoc {
  id          Int      @id @default(autoincrement())
  date        DateTime
  direction   String
  partyId     Int
  amount      Decimal  @default(0)
  reference   String?
  reason      String?
  note        String?
  createdById Int?
  createdAt   DateTime @default(now())
  party     Party        @relation(fields: [partyId], references: [id])
  createdBy User?        @relation("ReturnCreatedBy", fields: [createdById], references: [id])
  lines     ReturnLine[]
  @@index([date])
  @@index([partyId])
}
model ReturnLine {
  id       Int     @id @default(autoincrement())
  returnId Int
  itemId   Int
  quantity Decimal
  rate     Decimal
  amount   Decimal
  returnDoc ReturnDoc @relation(fields: [returnId], references: [id], onDelete: Cascade)
  item      Item      @relation(fields: [itemId], references: [id])
  @@index([returnId])
  @@index([itemId])
}

// quantity signed (negative removes stock). reason DAMAGE | SHORTAGE | EXCESS | CORRECTION. Stock only, no money.
model StockAdjustment {
  id          Int      @id @default(autoincrement())
  date        DateTime
  itemId      Int
  quantity    Decimal
  reason      String
  note        String?
  createdById Int?
  createdAt   DateTime @default(now())
  item      Item  @relation(fields: [itemId], references: [id])
  createdBy User? @relation("AdjustmentCreatedBy", fields: [createdById], references: [id])
  @@index([date])
  @@index([itemId])
}
```

If you ever change an existing database where columns move (e.g. single-item entries to lines), write the migration SQL by hand (`prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script`), add `INSERT ... SELECT` steps that copy existing data before columns are dropped, and apply with `prisma migrate deploy`. Never lose data. (`prisma migrate dev` refuses to run non-interactively when data would be lost.)

## 4. Login, sessions and roles

- Username + password, no outside service, no public sign-up. Owner creates users in Settings → Users.
- Passwords hashed with Node `crypto.scrypt` (N 16384, r 8, p 1, keylen 64, 16-byte random salt), stored as `scrypt$N$r$p$saltB64$hashB64`, verified with `timingSafeEqual`. Minimum length 8.
- Session: 32 random bytes (base64url) in an httpOnly cookie `bms_session`, `sameSite lax`, path `/`, expires 30 days, `secure` in production unless env `INSECURE_COOKIES=1` (only for local production testing over http). The database stores only the SHA-256 of the token.
- `getCurrentUser()` (React `cache`): `connection()`, read cookie, find session, reject if expired or user inactive. `requireUser()` redirects to `/login`. `requireOwner()` redirects staff to `/outgoing` (STAFF_HOME). `isOwner(user)`.
- Brute-force guard in memory: 5 wrong passwords for a username lock it for 15 minutes ("Too many failed attempts. Try again in 15 minutes."). When the username doesn't exist, still compare against a dummy hash (no timing leak). Error text "Wrong username or password". "Enter username and password" when empty.
- After login: redirect to `?next=` if it is a safe local path (starts with "/", not "//" or "/\"); owners default to `/`, staff to `/outgoing` (staff never redirected to "/"). Login writes an audit entry "<name> logged in".
- Logout deletes the session row and cookie, goes to `/login`. Login page redirects to home if already logged in.
- Change own password (My account): current password, new (min 8), confirm; on success all sessions of that user are deleted and a new session is created ("Password changed. Other devices have been logged out."), audit "Changed own password".
- `src/proxy.ts`: optimistic check only: if no `bms_session` cookie and path is not `/login`, redirect to `/login?next=<path+search>` (no `next` for "/"). Matcher excludes `_next/static`, `_next/image`, `favicon.ico`, `manifest.webmanifest`, `sw.js`, `offline.html`, `icons/` and image files. Real checks happen in every page and every server action.

| Permission | Owner | Staff |
|---|---|---|
| Add incoming, outgoing, payments, expenses, returns, stock adjustments | yes | yes |
| See Stock, Incoming, Outgoing, Payments, Expenses, Returns pages | yes | yes |
| Edit or delete any entry | yes | no |
| Mark cheques cleared/bounced | yes | no |
| Dashboard, Ledger, Dues ageing, Staff & salaries, Profit & Loss, Activity log, Settings, Users | yes | no |
| Excel export | all | only incoming, outgoing, payments, expenses, stock, returns, adjustments |

Staff opening an owner page is redirected to `/outgoing`; `?edit=` is ignored for staff and no edit/delete/cheque buttons render.

## 5. Server actions (`src/app/actions.ts`, `"use server"`) and validation

- Return type `ActionState = { ok: boolean; error?: string; at?: number }`.
- Helpers: `str(fd, key, required)` (trim, null if empty, "X is required"), `decimal(fd, key, required)` (must be a finite number ≥ 0, required means > 0; errors "X must be a positive number", "X must be more than 0"; returns the string), `intId`, `oneOf(fd, key, allowed, fallback)`, `dateOf(fd, key)` ("Date is invalid"). Labels derived from field names ("partyId" → "Party").
- `run(fn)`: executes inside `db.$transaction`, then `revalidatePath("/", "layout")`; InputError → message; unique constraint → "This name already exists"; others → "Could not save. Please try again." (logged).
- **Money maths** (`src/lib/money.ts`, shared with the browser): `lineAmount(qty, rate)` = `round(qty×1000) × round(rate×100) / 100000` to 2 decimals (exact, no float drift); `sumAmounts(lines)` sums in paise.
- **Item lines** come as repeated fields `line_itemId`, `line_quantity`, `line_rate`. Fully empty rows ignored; errors "Row N: choose an item", "Row N: quantity must be more than 0", "Row N: rate must be a positive number", "Add at least one item", max 50 rows. The document `amount` is always recomputed on the server.
- Documents (incoming, outgoing, returnDoc) saved by one function: create with nested lines and `createdById`; update replaces all lines (`deleteMany` + `create`). Return documents verify the party type matches the direction ("Choose a client" / "Choose a supplier").
- Headers: Incoming {date, partyId (required), typeId, freight, vehicleNo, billNo, note}; Outgoing {date, partyId, typeId, challanNo, status DELIVERED|PENDING, note}; Return {date, direction FROM_CLIENT|TO_SUPPLIER, partyId, reference, reason, note}.
- Payment {date, direction IN|OUT, partyId, amount (required), modeId, termId, reference, note, chequeNo, chequeDate (only with chequeNo), bankName (only with chequeNo)}. On create: `chequeStatus = chequeNo ? "PENDING" : ""`. On update: no chequeNo → ""; otherwise keep the current status (or PENDING if it had none).
- `setChequeStatus(id, "PENDING"|"CLEARED"|"BOUNCED")` (owner): only for payments with a cheque number; audit summary "Cheque 123456 from <party> cleared/bounced".
- Expense {date, categoryId (required), amount (required), modeId, paidTo, note}. StaffPayment {date, staffId, kind SALARY|WAGE|ADVANCE|BONUS, amount, modeId, note}. Staff {name, phone, role, wageType MONTHLY|DAILY, wageAmount, joinDate}. Party {type, name, phone, city, state, address, openingBalance, creditDays 0-365 ("Credit days must be between 0 and 365")}. Item {name, unit, defaultRate, lowStockLevel}.
- Stock adjustment {date, itemId, reason, quantity > 0, note, effect ADD|REMOVE}: DAMAGE and SHORTAGE always remove, EXCESS always adds, CORRECTION uses `effect`; stored signed.
- Options (Settings lists): create with `kind` validated against the list kinds, `sortOrder = max + 1`, audit "Added "X" to <list>".
- Create actions: any logged-in user for incoming, outgoing, payment, expense, return, adjustment. Owner only: all updates, all deletes, staff payments, staff members, parties, items, options, toggles, users, business settings, cheque status.
- `deleteRecord(entity, id)` for incoming, outgoing, payment, expense, staffPayment, returnDoc, stockAdjustment (lines cascade). `toggleActive(entity, id)` for option, item, party, staff (masters are deactivated, never deleted; they disappear from dropdowns but old records keep their names).
- Users: `createUser` (username lowercased, 3-30 of letters/numbers/dot/dash/underscore, name, role, password ≥ 8); `updateUser` (name, role, active checkbox, optional new password). Rules: you can't remove your own owner access ("You can't remove your own owner access"); there must always be at least one active owner; deactivating or resetting a password deletes that user's sessions.
- `saveBusinessSettings`: keys businessName (required), address, phone, email, gstin, invoiceFooter, whatsappTemplate (max 600 chars each).
- **Audit log** for every change: CREATE / UPDATE / DELETE / ACTIVATE / DEACTIVATE / LOGIN / PASSWORD with user, entity, id, summary, and JSON `before`/`after` snapshots (dates ISO, Decimals as strings, relations and `passwordHash`/`createdAt` excluded). Documents add an `items` text ("Grey Fabric 10×42.10; Cotton Yarn 2.5×300") so edits show item changes. Summaries: "Added delivery (2 items)", "Edited purchase entry", "Deleted expense", etc. (labels: incoming "Purchase entry", outgoing "Delivery", payment, expense, staffPayment "Staff payment", party, item, staff "Staff member", returnDoc "Return", stockAdjustment "Stock adjustment").

## 6. How the numbers are calculated (`src/lib/queries.ts`, `src/lib/report-math.ts`)

- `notBounced = { chequeStatus: { not: "BOUNCED" } }` is applied to EVERY payment total (ledger, cash in/out, summary, breakdowns, ageing, Excel totals). Bounced cheques are listed (struck through) but never counted.
- **Summary for a date range**: sales = Σ outgoing.amount − Σ client returns; purchases = Σ incoming.amount + Σ freight − Σ supplier returns; expenses = Σ expense; staff = Σ staff payments; grossProfit = sales − purchases; netProfit = sales − purchases − expenses − staff; cashIn = Σ payments IN (not bounced); cashOut = Σ payments OUT (not bounced) + expenses + staff. Also returns salesReturns, purchaseReturns. (This is a purchase-basis P&L; show a note that it can be switched to cost-of-goods-sold once the client confirms.)
- **Monthly series**: one row per month in the range (`MMM yy`), sales, purchases (incl. freight), expenses (incl. staff), profit; returns subtract from sales/purchases in their month.
- **Expense by category**: grouped totals (optionally a "Staff" slice), largest first, folded to max 6 slices ("Other"), then ordered by the categories' settings order so colors stay fixed.
- **Stock per item** = incoming qty − outgoing qty + client-return qty − supplier-return qty + adjustments (signed). Avg rate = purchase amount / purchase qty (or default rate), value = max(balance,0) × avg rate, `isLow` when lowStockLevel > 0 and balance ≤ level. Stock is never edited by hand.
- **Party balances**: client = opening + Σ deliveries − Σ payments IN (not bounced) − Σ client returns; supplier = opening + Σ purchases (incl. freight) − Σ payments OUT (not bounced) − Σ supplier returns. Each row: id, name, phone, city, state, creditDays, opening, billed, paid, returns, balance.
- **Party statement** (date order, running balance from opening): bills (debit; detail lists items "Grey Fabric 398 Mtr @ 72.4", ref = challan/bill no.), payments (credit; detail mode · terms · "cheque 123456 (SBI)" or reference; bounced → credit 0 with " - cheque bounced, X not counted"; pending → " - cheque not cleared yet"), returns (credit, "Goods returned: …" + reason).
- **Payment breakdown** (received by mode / by terms) folded to 6 and ordered by settings order.
- **Ageing** (pure function `ageBills(bills, credits, creditDays, asOf)`, in paise): all credits (payments not bounced + returns) pay off the OLDEST bills first (FIFO); each bill's unpaid remainder is aged by `days since bill date − credit days`: ≤ 0 "Not due", 1-30, 31-60, 61-90, 90+. Returns buckets, total, advance (overpayment), oldestOverdueDays. Opening balance counts as the oldest bill dated at the party's createdAt (negative opening = advance credit). `getAgeing(type)` returns rows with total > 0.5 sorted by oldest overdue, then total, plus bucket totals.
- **Period comparison**: `previousRange(r)` = same number of days right before; `pctChange(now, before)` = null when before is 0, else (now − before)/|before| × 100.
- **Today**: summary for today plus counts of deliveries and purchases today.
- **Pagination** (`src/lib/paginate.ts`): 50 per page; `pageOf(sp)`, `pageInfo(total, sp)` (page clamped to last, first/last row numbers), `paginate(rows, sp)` for in-memory lists. Big lists paginate in the database (`count` + `skip/take`).
- **Default date range**: last 6 months including the current month (from the 1st of the month 5 months ago until today). `?from=yyyy-mm-dd&to=yyyy-mm-dd` overrides.
- Formatting: Indian rupee `₹27,38,388` (no decimals) for totals; `money2` with paise for rates, line amounts, invoices; compact `₹4.5L` for chart axes; quantities up to 2 decimals; dates `dd MMM yyyy`.
- **Amount in words** (Indian system): "Rupees One Lakh Twenty Five Thousand Fifty Only", with " and Fifty Paise" when needed, crore/lakh/thousand.

## 7. URL filters (`src/lib/filters.ts`, shared by pages, KPIs, charts and Excel)

All filters live in the URL (bookmarkable). Search uses `contains` (case-insensitive on SQLite; on PostgreSQL add `mode: "insensitive"`). Any filter change removes `page` and `edit`.

- Incoming: `q` (bill no, vehicle no, note, supplier name, item name), `party`, `item` (documents containing the item), `type`.
- Outgoing: `q` (challan no, note, client name, item name), `party`, `item`, `status` (DELIVERED|PENDING), `type`.
- Payments: `q` (reference, note, cheque no, bank, party name), `dir` (IN|OUT), `party`, `mode`, `term`, `cheque` (ANY = any cheque, PENDING, CLEARED, BOUNCED).
- Expenses: `q` (paid to, note, category), `category`, `mode`.
- Staff payments: `q` (staff name, note), `staff`, `kind`.
- Returns: `q` (reference, reason, note, party, item), `dir` (FROM_CLIENT|TO_SUPPLIER), `party`, `item`.
- Adjustments: `q` (note, item), `item`, `reason`.
- Ledger: `type=supplier`, `q` (name, phone, city), `balance` = due (> 0.5) | advance (< −0.5) | settled.
- Activity: `filter` = changes (UPDATE, DELETE) | logins; `page`.
- Settings: `tab` = business | lists | items | clients | suppliers | users; `edit`.

## 8. Pages (all inside route group `(app)` with the shell, except login, print and error pages)

Every list page: header (title, description, period dropdown + dates + action buttons), filter bar with Excel button, KPI row, chart(s), table with 50-row pagination, and edit dialog driven by `?edit=<id>` (owner only). Tables show "Entered by" (createdBy name).

1. **Dashboard `/`** (owner): Today strip (Sales today, Deliveries, Cash in, Cash out, Expenses); Needs attention row (Cheques not cleared count + amount → /payments?cheque=PENDING; Dues overdue 30+ days amount + number of clients → /ageing; Items low on stock → /stock); 8 KPIs with "vs previous N days" change badges: Sales, Purchases, Expenses + Staff (sub "Staff ₹x"), Net profit (sub "N% of sales"), Cash received, Cash paid out, Pending from clients (all-time, sum of positive client balances, sub "All-time outstanding (khata)"), Stock value (sub "Payable to suppliers ₹x"). Panels: "Sales vs costs" line chart (Sales, Purchases, Expenses + staff), "Where the money goes" donut (expenses by category incl. Staff), "Net profit by month" bar chart (loss months in critical red), "Top pending payments" BarList of top 7 clients with links to their statements and a "View ledger" link, "Low stock" list when any.
2. **Product Incoming `/incoming`**: "New entry" dialog = purchase form (Date, Type (default first), Supplier with "(State)" (full width, hint "Add suppliers in Settings"), Items editor with freight in the total, Bill no., Vehicle / lorry no., Note). KPIs: Entries, Goods value, Freight, Total cost. Chart: "Incoming by month", stacked bars by supplier state (max 4 groups, rest "Other"). Table: Date, Supplier (+ state), Items (each line "name qty unit × rate", type badge), Amount, Freight, Bill / Vehicle, Entered by, actions (Print, Edit, Delete). Edit dialog keeps deactivated items/suppliers of that bill selectable.
3. **Product Outgoing `/outgoing`**: "New entry" = delivery form (Date, Type, Client "(City)", Items editor where choosing an item pre-fills its default rate if the rate is empty, Challan / invoice no., Delivery status (Delivered default / Pending), Note). KPIs: Deliveries, Sales value, Clients served, Pending deliveries. Chart: "Outgoing by month", stacked by item (from lines). Table: Date, Client (+ city), Items, Amount, Challan, Status badge, Entered by, actions (Print challan, Edit, Delete). Filters: Clients, Items, Statuses, Types.
4. **Stock `/stock`** (any user): description "Current stock in the Surat godown. Calculated automatically: incoming − outgoing (no manual editing)." Excel button. KPIs: Items in stock, Stock value (at average purchase rate), Low-stock items (warning tone), Items tracked. Chart: horizontal bars "Stock value by item" (low items amber). Table "Stock register": Item, Total in, Total out, Returns / adj. (net, with + sign), In stock, Avg. rate, Value, Status (Negative - check entries in red / Low in amber / OK).
5. **Payments `/payments`**: buttons "Received" (client payment, direction IN) and "Paid" (supplier payment, OUT); form fields Date, Client/Supplier, Amount, Mode (default first), Terms (default first), Reference / UTR, cheque fieldset (Cheque no., Cheque date, Bank), Note. KPIs: Received from clients, Paid to suppliers, Net cash flow, Cheques not cleared (all-time pending amount, sub "N cheques · M transactions in period"). Chart "Received vs paid by month" (grouped bars). Donuts "Received by mode" and "Received by terms". Table: Date, Party, Direction badge (↓ Received / ↑ Paid), Mode (+ "Chq 123456 · Bank" + status badge), Terms, Reference, Entered by, Amount (bounced struck through), actions (Cleared ✓ and Bounced ✗ for pending cheques with a confirm "Mark cheque N as bounced? It will no longer count as paid, and the party's balance goes back up.", Edit, Delete). Filters: Directions, Parties (with "(client)/(supplier)"), Modes, Terms, Cheques.
6. **Returns & adjustments `/returns`** (any user; edit/delete owner): tabs Returns / Stock adjustments. Returns tab: buttons "Client return" and "Supplier return" (forms: Date, Client/Supplier, Items editor (client returns prefill default rate), Against challan no. / Against bill no., Reason, Note). KPIs: Returned by clients (sub "N returns · reduces sales"), Returned to suppliers ("reduces purchases"), Return documents, Change to profit (supplier returns − client returns, green/red). Table: Date, Direction badge, Party, Items, Amount, Against / reason, actions. Adjustments tab: button "Adjustment" (form: Date, Item, Reason (Damaged (remove from stock) / Shortage (remove) / Excess found (add) / Count correction), "For count correction" Add to stock / Remove from stock, Quantity, Note). KPIs: counts of Damaged, Shortage, Excess found, Count corrections. Table: Date, Item, Quantity (signed, red/green), Reason badge, Note, Entered by, actions. Description "Change stock only - money and profit are not affected."
7. **Ledger (Khata) `/ledger`** (owner): Clients / Suppliers switch; filter bar (search name/phone/city, Balances: Has dues / We owe, Advance, Settled), "Ageing" link button, Excel. KPIs: Total billed / purchased, Total received / paid, Pending from clients / Payable to suppliers, Advance balance. BarList "Top pending balances"/"Top payables" (top 8). Table: Name (link to statement, city/state), Phone, Opening, Billed/Purchased, Received/Paid, Returns, Balance, WhatsApp reminder button for clients with balance > 0.5; footer totals.
8. **Statement `/ledger/[id]`** (owner): back link, header with "Client/Supplier · phone · city · state", buttons WhatsApp reminder (clients with dues), Print / PDF, Excel. KPIs: Opening balance, Billed/Purchased, Received/Paid, Balance due/payable. Table newest first, 50 per page: Date, Type badge (Bill / Payment / Return / Bounced), Details (bounced struck through), Debit, Credit, Balance; the opening balance row closes the last page. Unknown id → 404.
9. **Dues ageing `/ageing`** (owner): switch Clients (receivable) / Suppliers (payable), Excel. Bucket tiles (Not due yet, 1-30 days overdue, 31-60, 61-90, 90+, Total receivable/payable). Panel "Split by age" with "₹x (y%) is overdue · as on <date>" and the stacked bar + legend. Table: Name (link) + "Oldest N days overdue"/"Nothing overdue", Credit days, Not due, 1-30, 31-60, 61-90, 90+, Total, WhatsApp button (clients); footer totals; paginated.
10. **Expenses `/expenses`** (any user): "New entry" (Date, Category, Amount, Paid by (mode), Paid to, Note). KPIs: Total expenses, Today, Average per day, Entries. Charts: "Expenses by month" stacked by category (same categories and colors as the donut) and "By category" donut. Table: Date, Category badge, Paid to, Mode, Note, Entered by, Amount, actions. Filters: Categories, Modes.
11. **Staff `/staff`** (owner): buttons "Staff" (add member: Name, Phone, Role, Joining date, Wage type Monthly/Daily, Salary / daily wage) and "Payment" (Date, Staff member (active), Payment type Salary/Wage/Advance/Bonus, Amount, Paid by, Note). Filters: Staff, Payment types, search. KPIs: Active staff, Monthly wage bill (daily wage × 26), Paid in period, Advances in period. Chart "Payments per staff member" stacked by payment type. Staff list table (Name + phone, Role, Wage "/day" or "/month", Paid (period), Edit and Deactivate/Activate) and Payments table (Date, Staff, Type badge, Mode, Amount, Edit, Delete). URL `?editStaff=` edits a staff member, `?edit=` a payment.
12. **Profit & Loss `/profit-loss`** (owner): Excel. KPIs: Sales, Gross profit (% of sales), Expenses + staff (% of sales), Net profit (% of sales). Line chart Sales / Total costs / Net profit by month. P&L statement table: Sales (goods delivered), Less: purchases + freight, Gross profit, Less: each expense category, Less: staff salaries / wages, Net profit (red if negative) with the purchase-basis note. Monthly breakdown table (Month, Sales, Purchases, Expenses, Profit). "Profit by month" bars (loss months red).
13. **Activity log `/activity`** (owner): filter All / Edits & deletes / Logins, 50 per page. Table: When (dd MMM yyyy, HH:mm), Who, Action badge (Delete destructive, Update secondary, others outline), What ("Delivery #12"), Details = summary + for updates a list "field: old → new" with readable field names and ids resolved to names (party, item, type, mode, terms, category, staff member); for deletes a summary of the deleted record (date, party, item, items, quantity, rate, amount, freight, reference, bill no, challan no, note).
14. **Settings `/settings`** (owner), tabs: **Business** (inline form: Business name*, Address, Phone, Email, GSTIN (hint "Optional - shown on invoices when filled"), Footer / terms on invoices, WhatsApp payment reminder textarea with placeholder help `{name} {amount} {overdue} {business} {date}`; "Save details" shows "Saved"); **Lists & types** (cards for Incoming types, Outgoing types, Expense categories, Payment modes, Payment terms, Units, States; each lists values with Deactivate/Activate (deactivated shown struck through) and an inline "Add to …" input); **Items** (add/edit: Item name, Unit (from Units list), Default rate, Low-stock alert at; table Name, Unit, Default rate, Low-stock level, Edit, Activate/Deactivate); **Clients** and **Suppliers** (add/edit: Name, Phone, City (default "Surat" for new clients), State (from States list, default "Gujarat" for new clients), Opening balance due/payable, Credit days (default 30), Address; table Name (link to statement), Phone, City / State, Opening balance, Status, Edit, Activate/Deactivate); **Users** (add: Full name, Username, Role (Staff - add entries only / Owner - full access), Password; edit: Full name, Role, New password (optional, logs that user out), Active checkbox; table Name "(you)", Username (mono), Role badge, Status, Added date, Edit). All tables paginated. Default tab Business.
15. **My account `/account`** (any user): name, username, role, change-password form.
16. **Login `/login`**, **print pages**, **error pages**: see section 10 and the design prompt.

## 9. Excel export (`src/app/export/[kind]/route.ts`, GET)

- Requires login (401 "Please log in"), staff limited (403 "Not allowed") to: incoming, outgoing, payments, expenses, stock, returns, adjustments. Uses the same URL filters as the page. Unknown kind → 404.
- ExcelJS workbook (creator "Business Manager"). Each sheet: optional title row (bold 14pt indigo `#4338CA`) + blank row, header row white bold on indigo `#4F46E5`, frozen header, auto-filter, number formats money `"₹"#,##,##0.00`, quantity `#,##0.###`, date `dd mmm yyyy`, and a "Total" row with `SUM` formulas for total columns (light indigo fill). Response headers: xlsx content type, `attachment; filename="..."`, `Cache-Control: no-store`.
- Kinds and columns:
  - `incoming`: sheet "Purchases": Date, Bill no., Supplier, State, Items, Type, Vehicle, Amount*, Freight*, Entered by, Note; sheet "Item lines": Date, Bill no., Supplier, Item, Unit, Quantity*, Rate, Amount*. File `purchases-YYYYMMDD-YYYYMMDD.xlsx`.
  - `outgoing`: "Deliveries": Date, Challan no., Client, City, Items, Type, Status, Amount*, Entered by, Note; "Item lines" as above. `deliveries-....xlsx`.
  - `payments`: Date, Party, Direction, Mode, Terms, Reference, Cheque no., Bank, Cheque status (Not cleared / Cleared / Bounced (not counted)), Received*, Paid* (bounced left empty), Entered by, Note.
  - `expenses`: Date, Category, Paid to, Mode, Amount*, Entered by, Note.
  - `staff-payments`: Date, Staff, Role, Type, Mode, Amount*, Note.
  - `stock`: Item, Unit, Total in, Total out, In stock, Avg. rate, Value*, Low-stock level, Status.
  - `ledger` (`type=supplier` optional): Name, Phone, City, Opening*, Billed/Purchased*, Received/Paid*, Balance*.
  - `statement` (`id=`): Date, Type (Opening/Bill/Payment/Bounced/Return), Ref, Details, Debit*, Credit*, Balance.
  - `profit-loss`: sheet "Monthly" (Month, Sales*, Purchases*, Expenses + staff*, Net profit*) and "Summary" (Sales, Less: purchases + freight, Gross profit, Less: expenses, Less: staff, Net profit).
  - `returns`: Date, Direction, Party, Items, Against, Reason, Amount*.
  - `adjustments`: Date, Item, Unit, Quantity (+/-), Reason, Entered by, Note.
  - `ageing` (`type=supplier` optional): Name, Phone, Credit days, Not due*, 1-30*, 31-60*, 61-90*, 90+*, Total*, Oldest overdue (days).
  (* = totalled)

## 10. Print / Save as PDF

- `/print/outgoing/[id]` (delivery challan / invoice) and `/print/incoming/[id]` (purchase entry): any logged-in user. `/print/statement/[id]`: owner. Opened in a new tab from the row print icons and the statement page. Uses the business profile from Settings (fallback name "Business Manager"). Rates and amounts with paise; grand total includes freight for purchases; amount in words; signatures; invoice footer for deliveries. Unknown id → 404.

## 11. WhatsApp payment reminders

- Free "click to chat" links `https://wa.me/<number>?text=<encoded>` (no paid API). Number normalisation (`src/lib/whatsapp.ts`): 10-digit Indian mobile starting 6-9 → prefix 91; leading 0 + mobile → 91 + mobile; already 91 + mobile → as is; other numbers 11-15 digits NOT starting with 0 → as is (a leading 0 means a landline, e.g. "0261 2345678" → invalid); otherwise null and the link opens WhatsApp without a number (user picks the contact; button tooltip says so).
- Template from Settings (`whatsappTemplate`), placeholders `{name}`, `{amount}`, `{overdue}` (defaults to amount), `{business}`, `{date}`. Default: "Namaste {name} ji, this is a gentle reminder that {amount} is pending in your account with {business} as on {date}. Kindly arrange the payment at the earliest. Thank you!"
- Buttons: Ledger client rows with balance > 0.5 (icon), Ageing client rows (icon, with overdue amount), Statement header (full button "WhatsApp reminder") when balance > 0.5.

## 12. PWA

- `src/app/manifest.ts`: name "Business Manager", short_name "Business", description, id/start_url/scope "/", display standalone, orientation any, background `#f6f5fb`, theme `#4f46e5`, categories business/finance/productivity, icons 192, 512 (purpose any) and maskable 512, shortcuts "New delivery" (/outgoing), "Payments", "Expenses".
- `public/sw.js`: cache name `bm-shell-v1` with `/offline.html` and the two icons; skipWaiting / clients.claim; only for page navigations (GET) respond `fetch(req).catch(() => caches.match("/offline.html"))`. Never cache pages or data.
- Register the service worker only in production builds (`/sw.js`, scope "/", `updateViaCache: "none"`).
- "Install app" button driven by `beforeinstallprompt` (hidden when not available, removed after `appinstalled`).
- Root metadata: title template "%s · Business Manager", description, applicationName, appleWebApp { capable, title "Business" }.

## 13. Seed data (`prisma/seed.ts`, `npm run db:seed`)

Deterministic pseudo-random (seed 42, `x = x × 16807 mod 2147483647`). Wipes business data each run (children first: stock adjustments, returns, staff payments, expenses, payments, outgoing, incoming, staff, parties, items, options, audit log) but KEEPS users. Must produce a believable, **profitable** business.

- Users (only when no users exist): `owner` / `owner@1234` (OWNER, "Business Owner") and `staff` / `staff@1234` (STAFF, "Godown Staff"); override with env `SEED_OWNER_PASSWORD`, `SEED_STAFF_PASSWORD`; print them. Every seeded entry's `createdById` is a random active user.
- Options: Units Pcs, Mtr, Kg, Bag, Box, Roll; Incoming types Purchase, Stock transfer; Outgoing types Sale / delivery, Sample; Expense categories Fuel, Loading / unloading, Godown rent, Electricity, Tea & refreshments, Maintenance, Office, Miscellaneous; Payment modes Cash, Online / UPI, Bank transfer, Cheque; Payment terms Immediate, Daily, Monthly, Partial / credit; States Rajasthan, Maharashtra, Gujarat, Madhya Pradesh.
- Items (buy rate, sell rate, low level, qty range): Grey Fabric (Mtr, 42, 69, 1500, 800-2500), Cotton Yarn (Kg, 210, 345, 200, 100-400), Polyester Saree (Pcs, 380, 625, 80, 50-200), Dress Material (Pcs, 290, 480, 60, 40-160), Packing Cartons (Box, 35, 58, 100, 100-400). Item default rate = sell rate.
- Suppliers: Shree Ram Textiles (Bhilwara, Rajasthan, opening 25,000), Marwar Yarn Traders (Jodhpur, Rajasthan), Mahalaxmi Mills (Bhiwandi, Maharashtra), Sai Packaging Co. (Nashik, Maharashtra; supplies Packing Cartons; others supply the textile items).
- Clients (all Surat, Gujarat, phones 97xxxxxxxx): Patel Fashion House, Krishna Saree Center, Jay Ambe Garments, New Ring Road Traders, Om Sai Collection, Laxmi Creations, Varachha Textile Hub, Radhe Enterprise; every third has opening 15,000; credit days cycle 15 / 30 / 45.
- Staff: Ramesh Yadav (Godown manager, monthly 22,000), Suresh Patil (Driver, monthly 16,000), Mukesh Kumar (Loader, daily 600), Anil Rathod (Loader, daily 600), Priya Shah (Accountant, monthly 18,000); joined 24 months ago.
- Period: 12 months (from the 1st of the month 11 months ago until today), skipping Sundays, so "Last 6 months" has a previous period to compare.
- Opening stock: 20 months before the start (outside every date preset), each item max qty × 4, grouped into one bill per supplier, fully paid the same day (payment reference "Opening stock").
- Every Monday: restock each item by what was sold since the last restock × (0.92-1.00), one bill per supplier (freight 1,000-3,000, vehicle "RJ-xx-xxxx" or "MH-xx-xxxx", bill "B-xxxx", buy rate ±3%). Purchases follow sales, so every month is profitable.
- Each day: 1-2 delivery challans, each to a random client with 1-3 different items, qty = range/3.5 capped by stock, sell rate ±5%, challan "CH-xxxxx", 5% pending.
- Client returns ~5% of days (1 item, small qty, reason Damaged in transit / Wrong colour / Excess quantity / Quality issue). Supplier returns ~2% of days (Defective lot / Short width / Colour mismatch). Stock adjustments ~4% of days (Damage, Damage, Shortage, Excess with notes "Water damage in godown", "Short in bundle count", "Extra pieces found in stock check").
- Client payments ~75% of days: a random client pays 30-80% of what they owe (rounded to 100), terms Monthly in the first 5 days of a month else Immediate/Daily/Partial, half with a UTR reference. Supplier payments on Saturdays: 50-90% of dues (rounded to 1,000) for each supplier owed > 5,000 (70% chance), modes online/bank/cheque, terms Partial / credit.
- Daily expenses: tea 80-250 cash ("Tea stall"), fuel 800-3,000 (60% of days, "Petrol pump"), loading 500-2,000 cash (35%, note "Hamali"), occasional maintenance/office/misc. Monthly on the 1st working day: godown rent 35,000 (bank, "Landlord"), electricity 4,000-7,000 (online, "DGVCL"), salaries/wages for all staff (daily wage × 26), plus occasional advances (500-3,000).
- Cheques: payments made with the Cheque mode get a cheque number, date and bank (SBI, HDFC Bank, Bank of Baroda, ICICI Bank, Kotak Bank); the two newest cheques and any from the last 12 days stay PENDING, two older client cheques are BOUNCED, the rest CLEARED.
- Parties' createdAt set to one month before the start (opening balances are old dues in ageing).
- Business settings: "Shree Laxmi Trading Co.", "Shop 12, Textile Market, Ring Road, Surat, Gujarat 395002", "+91 98250 00000", "accounts@example.com", GSTIN empty, footer "Goods once sold will not be taken back. Subject to Surat jurisdiction.", the default WhatsApp template (upsert, don't overwrite existing values).
- Print a summary: counts of incoming, outgoing, payments (and cheques), expenses, staff payments, returns, stock adjustments.

## 14. Tests

- **Unit (Vitest, `vitest.config.mts`, alias `@` → `src`, `tests/unit/**/*.test.ts`)**:
  - money: `lineAmount("10","42.10")` = "421.00", `("0.1","3")` = "0.30", `("1.005","100")` = "100.50", `("12.345","10")` = "123.45"; `sumAmounts` 0.10 + 0.20 = "0.30"; amount in words (One Lakh Twenty Five Thousand Fifty, One Crore, Seventy Four Lakh…, paise, zero, nineteen); `money(2738388)` = "₹27,38,388".
  - reports: pagination (page 2 of 387 → 51-100, out-of-range page clamps to 8, junk = page 1, empty list), foldToOther, previousRange, pctChange (incl. loss → profit), monthlyBy (empty months, groups folding into Other).
  - ageing: bucket boundaries (0, 1, 30, 31, 90, 91), FIFO example (bills 10,000 at 130 days, 5,000 at 70 days, 8,000 at 10 days; credits 12,000; 30 credit days → notDue 8,000, 31-60 3,000, oldest 40 days), no payments, credit days 0, advance, paise precision; WhatsApp number normalisation (incl. landline "0261 2345678" → null) and link building.
- **End-to-end (Playwright, `playwright.config.ts`)**: uses the installed Chrome (`channel: "chrome"`), workers 1, not parallel, port 3200, output in `.playwright/test-results` and `.playwright/report`. `webServer` runs `scripts/test-server.sh`, which deletes and recreates `prisma/test.db` (`DATABASE_URL=file:./prisma/test.db`, `prisma migrate deploy`, seed) and runs `next start` with `INSECURE_COOKIES=1`. A setup project logs in as owner and staff and saves sessions to `tests/e2e/.auth/`. Projects: desktop (1440×900) and mobile (Pixel 7). Helpers: `choose()` (opens a styled dropdown with retries until the listbox appears, then picks an option), `kpi(page, label)`, `rupees()`.
  - auth: redirect with `next`, wrong password keeps username, exports need login, staff menu (6 links), staff redirected from owner pages, no edit/delete for staff even with `?edit=`, staff export allowed/forbidden, owner sees 4 groups and 13 links.
  - entries: create a 2-item delivery (live total ₹1,405), validation keeps typed values ("Row 1: quantity must be more than 0"), edit (remove a line, change qty → ₹786, activity log shows "items:" change), print challan (amount in words), delete; purchase total includes freight.
  - filters: status Pending + Clear, pagination 50 rows and reset on filter, period dropdown, payments direction + empty search, ledger balance filter.
  - export: delivery Excel rows and total equal the filtered page KPIs; every report exports a valid workbook.
  - dashboard: Today strip, ≥ 6 comparison badges, profit not negative; charts have real colors (not black).
  - features: 404 pages; client return raises stock and lowers balance; damage adjustment lowers stock; cheque counts while pending and stops counting when bounced (click retried until the status changes); ageing total equals ledger "Pending from clients"; WhatsApp link format and text; staff can use returns but not clear cheques or see ageing.
  - PWA: manifest/icons/sw/offline load without login; service worker registers.
  - UI: theme toggle switches and persists, `theme-switching` class removed afterwards; back-to-top appears and returns to top; business settings save.
  - layout: no overflow (page, tables, tab strips) at 768/1024/1280/1440 on all pages; header controls on one row at those widths; filter bar on one row at 1280/1440.
  - mobile: menu opens and navigates; no page scrolls sideways; multi-item dialog fits.

## 15. Files and folders

```
prisma/schema.prisma, prisma/seed.ts, prisma/migrations/, prisma.config.ts
scripts/test-server.sh
src/proxy.ts
src/app/layout.tsx (root, head theme script, service worker), globals.css, manifest.ts, icon.png, apple-icon.png,
  not-found.tsx, global-error.tsx, actions.ts, auth-actions.ts
src/app/(app)/layout.tsx, error.tsx, page.tsx (dashboard), incoming/, outgoing/, stock/, payments/, returns/,
  ledger/ (+ [id]/), ageing/, expenses/, staff/, profit-loss/, activity/, settings/ (+ business-form.tsx), account/ (+ change-password-form.tsx)
src/app/login/ (page.tsx, login-form.tsx)
src/app/print/incoming/[id], print/outgoing/[id], print/statement/[id]
src/app/export/[kind]/route.ts
src/components/ui/* (shadcn), charts/ (charts.tsx, bar-list.tsx), forms/ (entry-dialog, fields, fancy-select,
  entity-fields, line-items, row-actions, row-action-style, cheque-actions, use-form-action),
  layout/ (sidebar, nav, page, footer, filter-bar, date-range-filter, pagination, export-actions, whatsapp-button,
  theme-toggle, current-year, back-to-top, table-labels, pwa), print/ (print-shell, print-toolbar, document-sheet)
src/lib/ db.ts, auth.ts, password.ts, audit.ts, queries.ts, report-math.ts, money.ts, filters.ts, paginate.ts,
  request.ts, series.ts, format.ts, constants.ts, chart-colors.ts, theme-script.ts, excel.ts, whatsapp.ts
public/sw.js, public/offline.html, public/icons/
tests/unit/, tests/e2e/
README.md
```

## 16. README.md content

Sections: what the app is (template note: lists are editable in Settings); panels table; everyday features (search & filters, pagination, Excel, Print/PDF, cheque tracking, WhatsApp reminders, needs attention, friendly error pages, PWA); login & roles table and security notes (default logins, scrypt, 30-day sessions, lockout, server-side checks, HTTPS required in production, `INSECURE_COOKIES=1` for local tests); tech stack; getting started (`npm install`, `npx prisma migrate dev`, `npm run db:seed`, `npm run dev`); scripts table; how the numbers are calculated (stock, document amount, balances, ageing FIFO, net profit, adjustments); project layout; moving to PostgreSQL (provider, `@prisma/adapter-pg`, `DATABASE_URL`, new init migration, `mode: "insensitive"`); not built yet (GST invoices, password reset by SMS/email).

## 17. Acceptance checklist

- `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:e2e` all pass.
- Every page loads with no console errors and no hydration warnings in `npm run dev`.
- Dummy data: every month profitable, cheques in all three states, returns both ways, adjustments present.
- No em dashes or en dashes in any file.
