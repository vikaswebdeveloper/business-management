// What's new. Add a new entry at the top whenever something changes. Plain data, shown on /whats-new.
export type ChangeKind = "New" | "Improved" | "Security";

export type Release = {
  version: string;
  date: string;
  title: string;
  changes: { kind: ChangeKind; text: string }[];
};

export const CHANGELOG: Release[] = [
  {
    version: "1.1",
    date: "23 December 2026",
    title: "Accurate profit, live updates and easier renewals",
    changes: [
      { kind: "Improved", text: "Profit and loss now counts the cost of the goods you sold, at their average purchase price, instead of everything you bought. Returns, freight, damaged stock, expenses and staff pay are all taken into account." },
      { kind: "New", text: "Pages update by themselves within a few seconds when someone else adds or changes an entry." },
      { kind: "New", text: "Log in with your email. Administrators can create logins for each business, and only they can switch between businesses." },
      { kind: "New", text: "A demo account on the login page that anyone can try. It is refreshed every week." },
      { kind: "New", text: "Install the app on your phone, with a step-by-step guide on the Account page." },
      { kind: "Improved", text: "Billing now offers a simple renewal of your pack, monthly or yearly. Redesigned pricing page with clearer plans." },
      { kind: "Improved", text: "Show password button on every password field. The set-up checklist can be hidden once you are done." },
    ],
  },
  {
    version: "1.0",
    date: "23 December 2026",
    title: "Business management for every business",
    changes: [
      { kind: "New", text: "Sign up, choose a plan and pay online. Run up to five businesses from one account, each kept apart." },
      { kind: "New", text: "Sales with a Pending orders tab, and a set-up checklist on the dashboard for new businesses." },
      { kind: "New", text: "Share your price list on WhatsApp in one tap." },
      { kind: "Improved", text: "Simpler menu: Sales, Purchases, Products & stock, Clients & suppliers. Trips are now optional and can be turned on in Settings." },
      { kind: "Improved", text: "A new, cleaner font and better layouts on phones." },
    ],
  },
  {
    version: "0.6",
    date: "1 December 2026",
    title: "Help, guides and a public website",
    changes: [
      { kind: "New", text: "Public home, features, getting started, help, security and support pages." },
      { kind: "New", text: "Price list and Routes & places pages inside the app." },
      { kind: "Improved", text: "A floating navigation bar and one steady background on every public page." },
    ],
  },
  {
    version: "0.5",
    date: "28 November 2026",
    title: "Security hardening",
    changes: [
      { kind: "Security", text: "Stronger password rules and a longer, slower password hash." },
      { kind: "Security", text: "Login lock-out now works across servers and also limits repeated attempts from one network address." },
      { kind: "Security", text: "Security headers on every page, input limits on every form and safer Excel exports." },
      { kind: "Improved", text: "Vehicle number and truck number are now one field." },
    ],
  },
  {
    version: "0.4",
    date: "27 November 2026",
    title: "Trip cards and the daily summary",
    changes: [
      { kind: "New", text: "Daily and monthly summary with every trip, ready to print or save as PDF." },
      { kind: "New", text: "Entries are shown as cards: the important details first, everything else when you open the card." },
      { kind: "Improved", text: "A warning appears when a delivery is more than the stock you have." },
    ],
  },
  {
    version: "0.3",
    date: "26 November 2026",
    title: "Trucks, drivers and fixed prices",
    changes: [
      { kind: "New", text: "Truck number, driver name and the from and to places on every purchase and delivery." },
      { kind: "New", text: "A fixed price list. Entries fill the price in and lock it." },
      { kind: "Improved", text: "The database moved to PostgreSQL on Neon." },
    ],
  },
  {
    version: "0.2",
    date: "25 November 2026",
    title: "Accounts and reports",
    changes: [
      { kind: "New", text: "Ledger (khata), dues ageing, profit and loss, staff pay and the activity log." },
      { kind: "New", text: "Payments with cheque tracking, expenses, returns and stock adjustments." },
      { kind: "New", text: "WhatsApp reminders, Excel export, printable challans and statements." },
    ],
  },
  {
    version: "0.1",
    date: "24 November 2026",
    title: "First version",
    changes: [
      { kind: "New", text: "Purchases, deliveries and live stock." },
      { kind: "New", text: "Owner and staff logins, light and dark theme, works on phone and computer." },
    ],
  },
];
