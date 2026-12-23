import Link from "next/link";
import type { Metadata } from "next";
import { getSiteInfo } from "@/lib/site-settings";
import {
  BarChart3,
  BookOpen,
  Boxes,
  CalendarDays,
  Check,
  ClipboardList,
  FileSpreadsheet,
  Hourglass,
  LayoutGrid,
  MessageCircle,
  Receipt,
  Tag,
  Building2,
  Route,
  ShoppingBag,
  Undo2,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { Container, CtaBand, FeatureCard, PageHero, SectionHead } from "@/components/site/blocks";

export async function generateMetadata(): Promise<Metadata> {
  const info = await getSiteInfo();
  return {
    title: "Features",
    description: `Everything ${info.name} does: sales and orders, purchases, a fixed price list, stock, khata, payments, expenses, staff, reports and several businesses in one account.`,
  };
}

const GROUPS = [
  {
    id: "daily",
    n: "01",
    title: "Daily work",
    description: "The screens your team uses every day. Fast to fill, hard to get wrong.",
    items: [
      { icon: <ShoppingBag />, title: "Sales and orders", text: "One entry per sale with several products. Keep it as a pending order until it is delivered, then print the invoice." },
      { icon: <ClipboardList />, title: "Purchases", text: "Bills from your suppliers with several products and freight. Every purchase adds to stock." },
      { icon: <Tag />, title: "One price list", text: "Set each product's selling and purchase price once. Entries use it automatically, and you can share it on WhatsApp." },
      { icon: <Wallet />, title: "Payments and cheques", text: "Record money received and paid by cash, UPI, bank or cheque. Mark cheques cleared or bounced." },
      { icon: <Receipt />, title: "Expenses", text: "Rent, electricity, transport and more, grouped by category with simple charts. You choose the categories." },
    ],
  },
  {
    id: "accounts",
    n: "02",
    title: "Stock and accounts",
    description: "Calculated for you from the daily entries.",
    items: [
      { icon: <Boxes />, title: "Live stock", text: "Always up to date, with low-stock alerts and a warning if a sale is more than what you have." },
      { icon: <BookOpen />, title: "Clients and suppliers (khata)", text: "A running balance for everyone you buy from or sell to, with a printable statement." },
      { icon: <Hourglass />, title: "Dues ageing", text: "See which bills are overdue and by how long, with a one-tap WhatsApp reminder." },
      { icon: <Undo2 />, title: "Returns and adjustments", text: "Goods returned by clients or to suppliers, and damaged, short or extra stock." },
    ],
  },
  {
    id: "reports",
    n: "03",
    title: "Reports and control",
    description: "Understand the business and keep it under control.",
    items: [
      { icon: <BarChart3 />, title: "Dashboard and profit and loss", text: "Sales, purchases, expenses, cash and profit, compared with the previous period." },
      { icon: <CalendarDays />, title: "Daily and monthly summary", text: "One page for a day or a month with every sale and purchase. Print it or save it as PDF." },
      { icon: <Users />, title: "Staff and salaries", text: "Salaries, daily wages, advances and bonuses, included in your costs." },
      { icon: <ClipboardList />, title: "Activity log", text: "Who changed what and when, with the old and new values." },
      { icon: <Building2 />, title: "Several businesses", text: "One account for all your businesses. Each has its own data, reports and logins, and you can switch between them." },
      { icon: <Route />, title: "Trips, when you need them", text: "Turn on trips to record the vehicle, driver and route on each order, with a page for your busiest routes." },
      { icon: <FileSpreadsheet />, title: "Excel and print", text: "Export any list to Excel. Print invoices, challans and statements." },
      { icon: <MessageCircle />, title: "WhatsApp reminders", text: "Payment reminders and your price list, sent from your own WhatsApp." },
    ],
  },
];

const BEFORE = ["Prices typed by hand, sometimes wrongly", "Stock counted at the end of the week", "Balances worked out on a calculator", "Profit known only after the month closes"];
const AFTER = ["Prices fixed in one list and locked on entry", "Stock updates with every entry", "Balances calculated automatically", "Profit visible every day on the dashboard"];

export default async function FeaturesPage() {
  const info = await getSiteInfo();
  return (
    <>
      <PageHero
        title="Simple to use every day. Complete when you need the details."
        description={`${info.name} covers the whole cycle from the first order of the day to the profit at the end of the month.`}
        icon={<LayoutGrid />}
      />

      <div className="pb-6">
        <Container>
          <nav aria-label="Feature groups" className="flex flex-wrap gap-x-6 gap-y-2 border-b pb-4">
            {GROUPS.map((g) => (
              <a
                key={g.id}
                href={`#${g.id}`}
                className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground transition-colors hover:text-primary"
              >
                <span className="text-xs text-muted-foreground tabular-nums">{g.n}</span>
                {g.title}
              </a>
            ))}
          </nav>
        </Container>
      </div>

      {GROUPS.map((g) => (
        <section key={g.id} id={g.id} className="scroll-mt-28 py-12 sm:py-16">
          <Container>
            <div className="flex items-end gap-4">
              <span className="text-5xl font-semibold tracking-tight text-primary/20 tabular-nums sm:text-6xl">{g.n}</span>
              <SectionHead center={false} title={g.title} description={g.description} />
            </div>
            <div className={`mt-8 grid gap-4 sm:grid-cols-2 ${g.items.length === 4 ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}>
              {g.items.map((f) => (
                <FeatureCard key={f.title} icon={f.icon} title={f.title}>
                  {f.text}
                </FeatureCard>
              ))}
            </div>
          </Container>
        </section>
      ))}

      <section className="py-12 sm:py-16">
        <Container>
          <SectionHead title="Before and after" description="What changes when the day's entries do the accounting for you." />
          <div className="mt-10 grid gap-4 md:grid-cols-2">
            <div className="rounded-3xl border bg-card p-6 sm:p-8">
              <h3 className="text-sm font-semibold tracking-wider text-muted-foreground uppercase">Without it</h3>
              <ul className="mt-5 grid gap-3.5">
                {BEFORE.map((t) => (
                  <li key={t} className="flex items-start gap-3 text-[15px] text-muted-foreground">
                    <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-red-500/10 text-red-600 dark:text-red-400">
                      <X className="size-3.5" />
                    </span>
                    {t}
                  </li>
                ))}
              </ul>
            </div>
            <div className="relative overflow-hidden rounded-3xl border border-primary/30 bg-card p-6 shadow-lg shadow-primary/10 sm:p-8">
              <div className="pointer-events-none absolute -top-16 -right-16 size-48 rounded-full bg-primary/10" />
              <h3 className="relative text-sm font-semibold tracking-wider text-primary uppercase">With {info.name}</h3>
              <ul className="relative mt-5 grid gap-3.5">
                {AFTER.map((t) => (
                  <li key={t} className="flex items-start gap-3 text-[15px]">
                    <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
                      <Check className="size-3.5" />
                    </span>
                    {t}
                  </li>
                ))}
              </ul>
              <Link href="/getting-started" className="relative mt-6 inline-flex text-sm font-medium text-primary hover:underline">
                See how to start
              </Link>
            </div>
          </div>
        </Container>
      </section>
      <CtaBand />
    </>
  );
}
