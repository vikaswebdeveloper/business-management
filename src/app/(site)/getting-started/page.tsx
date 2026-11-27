import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, BarChart3, Check, Database, LogIn, ReceiptIndianRupee, Rocket, Truck, Wallet } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Container, CtaBand, PageHero, SectionHead } from "@/components/site/blocks";
import { SITE } from "@/lib/site";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Getting started",
  description: `A step by step guide to your first day with ${SITE.name}: set up, enter a purchase and a delivery, record a payment and read the reports.`,
};

const STEPS = [
  {
    icon: <LogIn />,
    title: "Log in",
    where: "Log in page",
    text: "Use the username and password the owner gave you. Staff land on Product Outgoing; the owner lands on the Dashboard. Change the first password on the My account page.",
    tip: "Passwords need 10 or more characters with letters and numbers.",
  },
  {
    icon: <Database />,
    title: "Set up once (owner)",
    where: "Settings",
    text: "Add your clients and suppliers, your products with their fixed selling and purchase prices, and the places you use. Edit the lists of expense categories and payment modes if you need to.",
    tip: "Stock starts at zero. Enter stock you already have with a Stock adjustment (count correction), or with a purchase entry.",
  },
  {
    icon: <ReceiptIndianRupee />,
    title: "Enter a purchase",
    where: "Product Incoming",
    text: "Press New entry. Choose the supplier, add the truck number, the driver and the route, then pick the products and quantities. Prices fill in and lock by themselves.",
    tip: "Freight is added to the total for purchases.",
  },
  {
    icon: <Truck />,
    title: "Enter a delivery",
    where: "Product Outgoing",
    text: "Choose the client, the truck, the driver and the route, then the products and quantities. You see the live total, and a warning if you send more than the stock you have.",
    tip: "Open any entry card to print the challan.",
  },
  {
    icon: <Wallet />,
    title: "Record a payment",
    where: "Payments",
    text: "Press Received for money from a client or Paid for money to a supplier. Choose cash, UPI, bank or cheque. For cheques, add the number and bank so you can mark them cleared or bounced later.",
    tip: "Expenses such as fuel and rent go in the Expenses page.",
  },
  {
    icon: <BarChart3 />,
    title: "Read the numbers",
    where: "Dashboard, Daily summary, Ledger",
    text: "The dashboard shows sales, costs, cash and profit. The daily summary lists every trip for a day or month. The ledger shows what each client owes and what you owe each supplier.",
    tip: "Every list can be exported to Excel.",
  },
];

const DAILY = [
  "Enter each purchase and delivery as it happens",
  "Record every payment received or made",
  "Enter the day's expenses",
  "Check the daily summary at the end of the day",
  "Mark cheques cleared or bounced when the bank tells you",
];

export default function GettingStartedPage() {
  return (
    <>
      <PageHero
        eyebrow="Getting started"
        title="Your first day, in six steps"
        description="Follow these steps once. After that, the daily routine takes a few minutes."
        icon={<Rocket />}
        chips={["Set up once", "Enter trips", "Record payments", "Read reports"]}
      />

      <section className="pb-16 sm:pb-24">
        <Container className="max-w-4xl">
          <ol className="relative grid gap-5">
            <span aria-hidden className="absolute top-6 bottom-6 left-[1.7rem] hidden w-px bg-border sm:block" />
            {STEPS.map((s, i) => (
              <li key={s.title} className="relative flex gap-4 sm:gap-6">
                <span className="relative z-10 grid size-14 shrink-0 place-items-center rounded-2xl bg-brand text-white shadow-md shadow-primary/25 [&_svg]:size-6">{s.icon}</span>
                <div className="min-w-0 flex-1 rounded-3xl border bg-card p-5 shadow-xs sm:p-6">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="text-xs font-semibold text-muted-foreground tabular-nums">STEP {i + 1}</span>
                    <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary">{s.where}</span>
                  </div>
                  <h2 className="mt-2 text-lg font-semibold tracking-tight">{s.title}</h2>
                  <p className="mt-1.5 text-[15px] leading-relaxed text-muted-foreground">{s.text}</p>
                  <p className="mt-3 flex items-start gap-2 rounded-xl bg-muted/60 px-3 py-2 text-sm text-muted-foreground">
                    <Check className="mt-0.5 size-4 shrink-0 text-emerald-600" />
                    {s.tip}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </Container>
      </section>

      <section className="pb-16 sm:pb-24">
        <Container className="grid items-center gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
          <SectionHead
            eyebrow="The daily routine"
            title="Five small habits keep the books right"
            description="You do not need to calculate anything. Just make sure each thing that happens is entered."
          />
          <ul className="grid gap-3">
            {DAILY.map((t, i) => (
              <li key={t} className="flex items-center gap-4 rounded-2xl border bg-card p-4 shadow-xs">
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-emerald-500/12 text-sm font-semibold text-emerald-600 dark:text-emerald-400">{i + 1}</span>
                <span className="text-[15px]">{t}</span>
              </li>
            ))}
          </ul>
        </Container>
      </section>

      <section className="pb-16 sm:pb-24">
        <Container>
          <div className="flex flex-col items-start gap-5 rounded-3xl border bg-card p-8 shadow-sm shadow-primary/5 sm:flex-row sm:items-center sm:justify-between sm:p-10">
            <div>
              <h2 className="text-xl font-semibold tracking-tight">Stuck on something?</h2>
              <p className="mt-1 text-[15px] text-muted-foreground">Look in Help first. It answers the questions people ask most.</p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link href="/help" className={cn(buttonVariants())}>
                Open Help <ArrowRight className="size-4" />
              </Link>
              <Link href="/support" className={cn(buttonVariants({ variant: "outline" }))}>
                Contact support
              </Link>
            </div>
          </div>
        </Container>
      </section>
      <CtaBand />
    </>
  );
}
