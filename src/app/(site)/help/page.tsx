import Link from "next/link";
import type { Metadata } from "next";
import { BookOpen, ChevronDown, CircleHelp, KeyRound, LineChart, Wallet, Wrench } from "lucide-react";
import { Container, CtaBand, PageHero } from "@/components/site/blocks";
import { SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: "Help and FAQ",
  description: `Answers to common questions about ${SITE.name}: accounts, entries, money, reports and fixing mistakes.`,
};

const GROUPS = [
  {
    id: "account",
    title: "Accounts and logins",
    icon: <KeyRound />,
    items: [
      { q: "Who can log in?", a: "Only people the owner has added in Settings, Users. There is no public sign-up. The owner has full access; staff can add daily entries and view their lists only." },
      { q: "I forgot my password.", a: "Ask the owner to set a new one in Settings, Users. If the owner is locked out, see the Support page." },
      { q: "Why was my account locked?", a: "Five wrong passwords in a row lock the account for 15 minutes to stop guessing. Wait and try again." },
      { q: "What makes a good password?", a: "At least 10 characters with letters and numbers, not a common word, and not your username." },
    ],
  },
  {
    id: "entries",
    title: "Purchases and deliveries",
    icon: <BookOpen />,
    items: [
      { q: "Why can't I change the price on an entry?", a: "Prices are fixed in the price list so nobody types a wrong rate. The owner changes prices in Settings, Items. Old entries keep the price they were saved with." },
      { q: "I made a mistake in an entry. How do I fix it?", a: "Staff cannot edit saved entries. Ask the owner, who can edit or delete it from the entry card. Every change is recorded in the activity log." },
      { q: "A warning says I do not have enough stock.", a: "The quantity is more than the stock the system knows about. Add the purchase entry or a stock adjustment first, then save the delivery. The warning does not block saving." },
      { q: "Where do I enter the truck and driver?", a: "On every purchase and delivery. Type the truck number and the driver's name, then choose the from and to places." },
      { q: "How is stock calculated?", a: "Incoming minus outgoing, plus client returns, minus supplier returns, plus or minus adjustments. You never edit stock directly." },
    ],
  },
  {
    id: "money",
    title: "Payments and balances",
    icon: <Wallet />,
    items: [
      { q: "What is the difference between Payments and the Ledger?", a: "Payments is the list of individual payments, filtered by dates. The Ledger is the balance for each client and supplier since the start: bills minus payments minus returns." },
      { q: "What happens when a cheque bounces?", a: "The owner marks it Bounced. It stops counting as paid everywhere, and the party's balance goes back up." },
      { q: "Why do Purchases and Paid to suppliers differ?", a: "Purchases are goods bought. Paid to suppliers is cash actually paid. You can buy today and pay later, so the two do not have to match." },
      { q: "Where do salaries and fuel go?", a: "Salaries, wages and advances go in Staff. Fuel, rent, electricity and other running costs go in Expenses. Both count in your costs." },
    ],
  },
  {
    id: "reports",
    title: "Reports and printing",
    icon: <LineChart />,
    items: [
      { q: "How do I print a challan or a statement?", a: "Open the entry card and choose Print, or open a party's statement in the Ledger and choose Print / PDF. Choose Save as PDF in the print window to keep a copy." },
      { q: "Can I export to Excel?", a: "Yes. Every list and report has an Excel button that exports exactly what you are looking at, including your filters." },
      { q: "What does the daily summary show?", a: "Sales, purchases, cash received and paid, expenses, profit and every trip with its truck and driver, for one day or one month." },
      { q: "How is profit worked out?", a: "Sales minus purchases (with freight), minus expenses and staff pay. Returns reduce sales or purchases." },
    ],
  },
  {
    id: "problems",
    title: "Something is not working",
    icon: <Wrench />,
    items: [
      { q: "The page looks old or broken.", a: "Press Ctrl and Shift and R together to refresh. If it still looks wrong, sign out and sign in again." },
      { q: "It says I am offline.", a: "Check your internet connection and try again. Nothing you entered is lost; unsaved entries are simply not saved until you are online." },
      { q: "A number looks wrong.", a: "Check the date range at the top of the page, and any filters. Open the Activity log to see recent changes. If it still looks wrong, contact support with a screenshot." },
    ],
  },
];

export default function HelpPage() {
  return (
    <>
      <PageHero
        eyebrow="Help"
        title="Help and frequently asked questions"
        description="Quick answers to the things people ask most. Choose a topic or scroll."
        icon={<CircleHelp />}
        chips={GROUPS.map((g) => g.title)}
      />

      <div className="pb-6">
        <Container>
          <nav aria-label="Help topics" className="flex flex-wrap gap-2">
            {GROUPS.map((g) => (
              <a
                key={g.id}
                href={`#${g.id}`}
                className="inline-flex items-center gap-2 rounded-full border bg-card px-4 py-2 text-sm font-medium transition-colors hover:border-primary/40 hover:text-primary"
              >
                {g.title}
              </a>
            ))}
          </nav>
        </Container>
      </div>

      <section className="pb-16 sm:pb-24">
        <Container className="grid gap-12">
          {GROUPS.map((g) => (
            <div key={g.id} id={g.id} className="scroll-mt-28">
              <div className="flex items-center gap-3">
                <span className="grid size-11 place-items-center rounded-2xl bg-brand text-white shadow-md shadow-primary/25 [&_svg]:size-5">{g.icon}</span>
                <h2 className="text-xl font-semibold tracking-tight">{g.title}</h2>
              </div>
              <div className="mt-5 grid items-start gap-3 md:grid-cols-2">
                {g.items.map((f) => (
                  <details key={f.q} className="group rounded-2xl border bg-card px-5 py-4 shadow-xs transition-shadow open:border-primary/30 open:shadow-md">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[15px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring/60 [&::-webkit-details-marker]:hidden">
                      {f.q}
                      <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform duration-200 group-open:rotate-180" />
                    </summary>
                    <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{f.a}</p>
                  </details>
                ))}
              </div>
            </div>
          ))}
          <p className="text-sm text-muted-foreground">
            Still stuck? Read the{" "}
            <Link href="/getting-started" className="font-medium text-primary hover:underline">
              getting started guide
            </Link>{" "}
            or{" "}
            <Link href="/support" className="font-medium text-primary hover:underline">
              contact support
            </Link>
            .
          </p>
        </Container>
      </section>
      <CtaBand />
    </>
  );
}
