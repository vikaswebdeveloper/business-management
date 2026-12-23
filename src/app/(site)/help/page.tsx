import Link from "next/link";
import type { Metadata } from "next";
import { BookOpen, ChevronDown, CircleHelp, CreditCard, KeyRound, LineChart, Wallet, Wrench } from "lucide-react";
import { Container, CtaBand, PageHero } from "@/components/site/blocks";
import { getSiteInfo } from "@/lib/site-settings";

export async function generateMetadata(): Promise<Metadata> {
  const info = await getSiteInfo();
  return {
    title: "Help and FAQ",
    description: `Answers to common questions about ${info.name}: accounts, entries, money, reports and fixing mistakes.`,
  };
}

const GROUPS = [
  {
    id: "account",
    title: "Accounts and logins",
    icon: <KeyRound />,
    items: [
      { q: "How do I get an account?", a: "Sign up with your email from the Pricing page and confirm the email we send you. You become the administrator of your account and can then add your businesses." },
      { q: "Who can log in?", a: "The administrator, and the people they add. Each business can have an owner, with full access to that business, and staff, who add daily entries and view their lists. Everyone logs in with their own email and password." },
      { q: "How do I add a login for my staff?", a: "Open the business, go to Settings, Users and choose New login. Enter their name, email and a password and choose owner or staff. That login only ever sees its own business." },
      { q: "Who can switch between businesses?", a: "Only the administrator. Owner and staff logins always open their own business." },
      { q: "I forgot my password.", a: "Choose Forgot password on the login page and we will email you a link to set a new one. The owner can also set a new password for staff in Settings, Users." },
      { q: "Can I try it without signing up?", a: "Yes. The login page shows a demo account anyone can use. It has sample data and is refreshed every week, so feel free to try anything." },
      { q: "Why was my account locked?", a: "Five wrong passwords in a row lock the account for 15 minutes to stop guessing. Wait and try again." },
      { q: "What makes a good password?", a: "At least 10 characters with letters and numbers, not a common word, and not the first part of your email." },
    ],
  },
  {
    id: "entries",
    title: "Sales and purchases",
    icon: <BookOpen />,
    items: [
      { q: "Why can't I change the price on an entry?", a: "Prices are fixed in the price list so nobody types a wrong rate. The owner changes prices in Settings, Items. Old entries keep the price they were saved with." },
      { q: "I made a mistake in an entry. How do I fix it?", a: "Staff cannot edit saved entries. Ask the owner, who can edit or delete it from the entry card. Every change is recorded in the activity log." },
      { q: "A warning says I do not have enough stock.", a: "The quantity is more than the stock the system knows about. Add the purchase entry or a stock adjustment first, then save the sale. The warning does not block saving." },
      { q: "How do I keep an order pending until it is delivered?", a: "Set the order status to Pending when you save the sale. It appears in the Pending orders tab on Sales. Open it and mark it Delivered when it goes out." },
      { q: "Can I record the vehicle and driver?", a: "Yes, if you deliver with your own vehicles. The owner turns on Record trips in Settings, Business. Sales and purchases then ask for the vehicle, driver and route, and a Trips page appears." },
      { q: "How is stock calculated?", a: "Purchases minus sales, plus client returns, minus supplier returns, plus or minus adjustments. You never edit stock directly." },
    ],
  },
  {
    id: "money",
    title: "Payments and balances",
    icon: <Wallet />,
    items: [
      { q: "What is the difference between Payments and Clients & suppliers?", a: "Payments is the list of individual payments, filtered by dates. Clients & suppliers shows the balance for each client and supplier since the start: bills minus payments minus returns." },
      { q: "What happens when a cheque bounces?", a: "The owner marks it Bounced. It stops counting as paid everywhere, and the party's balance goes back up." },
      { q: "Why do Purchases and Paid to suppliers differ?", a: "Purchases are goods bought. Paid to suppliers is cash actually paid. You can buy today and pay later, so the two do not have to match." },
      { q: "Where do salaries and running costs go?", a: "Salaries, wages and advances go in Staff. Rent, transport, electricity and other running costs go in Expenses. Both count in your costs." },
    ],
  },
  {
    id: "reports",
    title: "Reports and printing",
    icon: <LineChart />,
    items: [
      { q: "How do I print an invoice or a statement?", a: "Open the sale and choose Print, or open a client's statement in Clients & suppliers and choose Print / PDF. Choose Save as PDF in the print window to keep a copy." },
      { q: "Can I export to Excel?", a: "Yes. Every list and report has an Excel button that exports exactly what you are looking at, including your filters." },
      { q: "What does the daily summary show?", a: "Sales, purchases, cash received and paid, expenses, profit and every entry, for one day or one month. Open it from the Daily summary tab on the Dashboard." },
      { q: "How is profit worked out?", a: "Net sales (sales less returns from clients) minus the cost of the goods you sold, at their average purchase price, gives gross profit. Freight on purchases, damaged or missing stock, expenses and staff pay are then taken off to give net profit. Stock you have bought but not yet sold is not a cost; it is shown as stock value." },
      { q: "Why is my profit not sales minus purchases?", a: "Because goods still on the shelf are not a loss. If you buy 100 and sell 60, only the cost of those 60 counts against this period. Purchases are still shown on the Profit and loss page for information." },
      { q: "Do pages update by themselves?", a: "Yes. When someone else adds or changes an entry in your business, the page you have open updates within a few seconds. If you are typing, it waits until you finish." },
    ],
  },
  {
    id: "billing",
    title: "Plans and payments",
    icon: <CreditCard />,
    items: [
      { q: "How do I pay for a plan?", a: "The administrator opens Billing and pays with UPI, a card or net banking through Razorpay. Every payment is listed on the same page." },
      { q: "Can I buy another plan on top of mine?", a: "No, you renew the pack you have, monthly or yearly. The new time starts when your current plan ends, so you never lose days. To change to a bigger or smaller pack, write to us from the Support page." },
      { q: "What happens when my plan ends?", a: "For 7 days you can still log in and view everything, but not add entries. Then logins close until the plan is renewed. Nothing is deleted." },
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
        title="Help and frequently asked questions"
        description="Quick answers to the things people ask most. Choose a topic or scroll."
        icon={<CircleHelp />}
      />

      <div className="pb-6">
        <Container>
          <nav aria-label="Help topics" className="flex flex-wrap gap-x-6 gap-y-2 border-b pb-4">
            {GROUPS.map((g) => (
              <a
                key={g.id}
                href={`#${g.id}`}
                className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground transition-colors hover:text-primary"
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
