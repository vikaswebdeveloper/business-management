export const STAFF_HOME = "/outgoing";
/** business setting that hides the dashboard's Get started checklist */
export const SETUP_HIDDEN = "setupChecklistHidden";
/** In production the cookie gets the __Host- prefix: browsers then refuse it unless it is Secure, path / and has no Domain. */
export const SESSION_COOKIE =
  process.env.NODE_ENV === "production" && process.env.INSECURE_COOKIES !== "1" ? "__Host-bms_session" : "bms_session";

export const OPTION_KINDS = [
  { kind: "PLACE", title: "Places (from / to)", singular: "place" },
  { kind: "INCOMING_TYPE", title: "Incoming types", singular: "incoming type" },
  { kind: "OUTGOING_TYPE", title: "Outgoing types", singular: "outgoing type" },
  { kind: "EXPENSE_CATEGORY", title: "Expense categories", singular: "expense category" },
  { kind: "PAYMENT_MODE", title: "Payment modes", singular: "payment mode" },
  { kind: "PAYMENT_TERM", title: "Payment terms", singular: "payment term" },
  { kind: "UNIT", title: "Units", singular: "unit" },
  { kind: "STATE", title: "States", singular: "state" },
] as const;

export type OptionKind = (typeof OPTION_KINDS)[number]["kind"];

export const OPTION_KIND_VALUES = OPTION_KINDS.map((k) => k.kind) as string[];

export const STAFF_KINDS = [
  { value: "SALARY", label: "Salary" },
  { value: "WAGE", label: "Wage" },
  { value: "ADVANCE", label: "Advance" },
  { value: "BONUS", label: "Bonus" },
];

export const WAGE_TYPES = [
  { value: "MONTHLY", label: "Monthly" },
  { value: "DAILY", label: "Daily" },
];

export const ADJUST_REASONS = [
  { value: "DAMAGE", label: "Damaged (remove from stock)" },
  { value: "SHORTAGE", label: "Shortage (remove from stock)" },
  { value: "EXCESS", label: "Excess found (add to stock)" },
  { value: "CORRECTION", label: "Count correction" },
];

export const ADJUST_REASON_LABEL: Record<string, string> = {
  DAMAGE: "Damaged",
  SHORTAGE: "Shortage",
  EXCESS: "Excess found",
  CORRECTION: "Count correction",
};

export const CHEQUE_LABEL: Record<string, string> = {
  PENDING: "Not cleared",
  CLEARED: "Cleared",
  BOUNCED: "Bounced",
};

export const RETURN_REASON_SUGGESTIONS = ["Damaged in transit", "Wrong colour", "Excess quantity", "Quality issue"];

export const BUSINESS_KEYS = [
  "businessName",
  "address",
  "phone",
  "email",
  "gstin",
  // GST: REGULAR | COMPOSITION | UNREGISTERED (see src/lib/gst.ts GstScheme)
  "gstScheme",
  // 2-digit GST state code of the business (taken from the GSTIN when there is one)
  "gstState",
  "legalName",
  "pan",
  "pincode",
  // prefix of tax invoice numbers, e.g. INV gives INV/26-27/0001
  "invoicePrefix",
  // "false" turns off rounding bills to whole rupees
  "roundOff",
  // "true" when the business must issue e-invoices (turnover above the limit)
  "eInvoice",
  // letter of undertaking for exports and SEZ supplies without payment of IGST: its ARN and the last day it is valid
  "lutNumber",
  "lutValidUpto",
  // transport businesses: GST on freight, RCM (5% paid by registered clients, the default), FCM12 (12% on the bill) or OFF
  "gtaMode",
  "bankName",
  "bankAccount",
  "bankIfsc",
  "invoiceFooter",
  "whatsappTemplate",
  // printing (Settings, Printing): terms on invoices, who signs, default paper (a4 | a5 | thermal), UPI ID and payee
  // name. The logo and signature images are kept apart (src/lib/print-options.ts IMAGE_KEYS).
  "invoiceTerms",
  "signatoryName",
  "printPaper",
  "upiId",
  "upiName",
] as const;

export const ENTITY_LABEL: Record<string, string> = {
  incoming: "Purchase entry",
  outgoing: "Delivery",
  payment: "Payment",
  expense: "Expense",
  staffPayment: "Staff payment",
  party: "Party",
  item: "Item",
  staff: "Staff member",
  returnDoc: "Return",
  stockAdjustment: "Stock adjustment",
  ledgerAccount: "Ledger account",
  journal: "Journal voucher",
  quotation: "Quotation",
  purchaseOrder: "Purchase order",
  option: "List value",
  user: "User",
  setting: "Business details",
  session: "Login",
};

/** also: other pages reached through this entry's tabs; the entry stays highlighted on them */
/** trips: only shown when the business records trips */
export type NavItem = { href: string; label: string; icon: string; owner?: boolean; trips?: boolean; also?: string[] };
export type NavGroup = { title: string; items: NavItem[] };

export const NAV_GROUPS: NavGroup[] = [
  { title: "Overview", items: [{ href: "/dashboard", label: "Dashboard", icon: "LayoutDashboard", owner: true, also: ["/summary"] }] },
  {
    title: "Buy and sell",
    items: [
      { href: "/outgoing", label: "Sales", icon: "ArrowUpFromLine", also: ["/quotations"] },
      { href: "/incoming", label: "Purchases", icon: "ArrowDownToLine", also: ["/purchase-orders"] },
      { href: "/payments", label: "Payments", icon: "Wallet" },
      { href: "/expenses", label: "Expenses", icon: "Receipt" },
      { href: "/returns", label: "Returns", icon: "Undo2" },
    ],
  },
  {
    title: "Products",
    items: [
      { href: "/stock", label: "Products & stock", icon: "Boxes", also: ["/prices"] },
      { href: "/routes", label: "Trips", icon: "Route", trips: true },
    ],
  },
  {
    title: "People and accounts",
    items: [
      { href: "/ledger", label: "Clients & suppliers", icon: "BookOpen", owner: true, also: ["/ageing"] },
      { href: "/staff", label: "Staff", icon: "Users", owner: true },
      { href: "/profit-loss", label: "Profit & Loss", icon: "TrendingUp", owner: true },
      { href: "/books", label: "Books & balance sheet", icon: "Scale", owner: true },
      { href: "/reports", label: "Reports", icon: "ClipboardList", owner: true },
      { href: "/gst", label: "GST returns", icon: "Landmark", owner: true },
      { href: "/settings", label: "Settings", icon: "Settings", owner: true, also: ["/activity"] },
    ],
  },
];

/** Titles of the pages that are reached through tabs (shown in the phone header). */
export const TAB_PAGE_TITLES: Record<string, string> = {
  "/summary": "Daily summary",
  "/prices": "Price list",
  "/ageing": "Dues ageing",
  "/activity": "Activity log",
  "/books/journal": "Journal vouchers",
  "/quotations": "Quotations",
  "/purchase-orders": "Purchase orders",
  "/books/trial-balance": "Trial balance",
  "/books/balance-sheet": "Balance sheet",
};

export const ADMIN_NAV: NavGroup[] = [
  {
    title: "Organisation",
    items: [
      { href: "/businesses", label: "Businesses", icon: "Building2" },
      { href: "/billing", label: "Billing", icon: "CreditCard" },
    ],
  },
];

export const PLATFORM_NAV: NavGroup[] = [
  {
    title: "Platform",
    items: [
      { href: "/platform", label: "Customers", icon: "Building2" },
      { href: "/platform/payments", label: "Payments", icon: "CreditCard" },
      { href: "/platform/queries", label: "Messages", icon: "MessageSquare" },
      { href: "/platform/emails", label: "Emails", icon: "Mail" },
      { href: "/platform/settings", label: "Site settings", icon: "Settings" },
    ],
  },
];

export const ROLE_LABEL: Record<string, string> = { PLATFORM: "Platform owner", ADMIN: "Administrator", OWNER: "Business owner", STAFF: "Staff" };
