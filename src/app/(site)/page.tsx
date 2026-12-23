import Link from "next/link";
import type { Metadata } from "next";
import {
  ArrowRight,
  BookOpen,
  Boxes,
  Building2,
  Calculator,
  CalendarDays,
  Check,
  ClipboardList,
  FileSpreadsheet,
  Lock,
  MessageCircle,
  ScrollText,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Store,
  Tag,
  Truck,
  Warehouse,
  Wallet,
  Wrench,
} from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Container, CtaBand, Faq, FeatureCard, SectionHead } from "@/components/site/blocks";
import { PricingPlans } from "@/components/site/pricing-plans";
import { DashboardPreview } from "@/components/site/dashboard-preview";
import { getSiteInfo } from "@/lib/site-settings";
import { cn } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  const info = await getSiteInfo();
  return {
    title: { absolute: `${info.name} · ${info.tagline}` },
    description: info.description,
  };
}

const FEATURES = [
  { icon: <ClipboardList />, title: "Sales and orders", text: "Record a sale in seconds. Keep it as a pending order until it is delivered, then print the invoice or challan." },
  { icon: <Tag />, title: "One price list", text: "Set each product's price once. Every sale and purchase fills it in, so nobody types a wrong rate. Share it on WhatsApp." },
  { icon: <Boxes />, title: "Stock that updates itself", text: "Purchases add stock, sales remove it. You are warned before you sell more than you have." },
  { icon: <BookOpen />, title: "Khata for every client and supplier", text: "See who owes you and whom you owe, with full statements and WhatsApp payment reminders." },
  { icon: <Wallet />, title: "Payments, expenses and staff", text: "Cash, UPI, bank or cheque. Track cheques until they clear, and keep expenses and staff pay in one place." },
  { icon: <Building2 />, title: "Several businesses, kept apart", text: "Run more than one business from one account. Each has its own data, reports and logins." },
];

const STEPS = [
  { n: "1", title: "Set up once", text: "Add your products with their prices, your clients and your suppliers. A checklist guides you." },
  { n: "2", title: "Enter the day's work", text: "Sales, purchases, payments and expenses. Prices fill in by themselves; the rest is calculated." },
  { n: "3", title: "Read your numbers", text: "Dashboard, daily summary, balances and profit, always up to date. Print or export to Excel." },
];

const SECURITY = [
  { icon: <Lock />, title: "Your own logins", text: "Separate logins for you, each business owner and staff, each seeing only what they need." },
  { icon: <ScrollText />, title: "Every change is logged", text: "See who added, edited or deleted what, and what the old values were." },
  { icon: <ShieldCheck />, title: "Private by design", text: "Each business's data is kept apart and sent over encrypted connections. We never sell or share it." },
  { icon: <Smartphone />, title: "Works on every device", text: "Use it on a phone in the shop or a computer in the office. Install it like an app." },
];

const MADE_FOR = [
  { icon: <Store />, label: "Shops and kirana" },
  { icon: <Warehouse />, label: "Wholesalers" },
  { icon: <ShoppingBag />, label: "Traders and distributors" },
  { icon: <Truck />, label: "Transport and supply" },
  { icon: <Wrench />, label: "Hardware and electricals" },
];

const ACCOUNTS = [
  { k: "Net sales", v: "Sales less returns from clients" },
  { k: "Cost of goods sold", v: "What the goods you sold cost you, at average purchase price" },
  { k: "Gross profit", v: "Net sales less cost of goods sold" },
  { k: "Running costs", v: "Freight, damaged stock, expenses and staff pay" },
  { k: "Net profit", v: "What is left: your real earnings for the period" },
];

const HOME_FAQ = [
  { q: "Can I try it first?", a: "Yes. The login page has a demo account with sample data that anyone can use. It is refreshed every week." },
  { q: "Do I need to know accounting?", a: "No. You enter sales, purchases, payments and expenses the way you already do. Balances, stock and profit are worked out for you." },
  { q: "Can my staff use it?", a: "Yes. Give each person their own login. Staff can make entries; reports and settings stay with the owner." },
  { q: "Does it work on a phone?", a: "Yes. It works in any browser, and you can install it on your phone's home screen like an app." },
];

const SAMPLE = [
  { p: "Patel Fashion House", d: "26 Nov 2026 · 3 items", s: "Delivered", a: "₹49,215", c: "bg-emerald-500" },
  { p: "Shah Garments", d: "26 Nov 2026 · 2 items", s: "Pending", a: "₹12,785", c: "bg-amber-500" },
  { p: "Om Textiles", d: "25 Nov 2026 · 5 items", s: "Delivered", a: "₹62,150", c: "bg-emerald-500" },
];

export default function HomePage() {
  return (
    <>
      {/* hero */}
      <section className="relative overflow-hidden">
        <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(48rem_28rem_at_15%_10%,color-mix(in_oklch,var(--primary)_13%,transparent),transparent_70%),radial-gradient(40rem_26rem_at_90%_30%,color-mix(in_oklch,var(--brand-2)_12%,transparent),transparent_70%)]" />
        <Container className="relative grid items-center gap-12 pt-28 pb-14 sm:pt-32 sm:pb-20 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:pt-36 lg:pb-24">
          <div>
            <h1 className="text-4xl leading-[1.1] font-semibold tracking-tight sm:text-5xl">
              Run your business from one place. <span className="text-brand">The accounts do themselves.</span>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
              Orders, stock, payments, expenses and staff for small and growing businesses. Enter the day&apos;s sales and purchases once and get balances and profit without spreadsheets.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/pricing" className={cn(buttonVariants({ size: "lg" }), "h-11 px-5 text-[15px]")}>
                Get started <ArrowRight className="size-4" />
              </Link>
              <Link href="#how-it-works" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-11 px-5 text-[15px]")}>
                See how it works
              </Link>
            </div>
            <ul className="mt-8 grid gap-2 text-sm text-muted-foreground sm:grid-cols-2">
              {["Prices filled in automatically", "Stock updates by itself", "Khata for every client", "Works on phone and computer"].map((t) => (
                <li key={t} className="flex items-center gap-2">
                  <Check className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  {t}
                </li>
              ))}
            </ul>
          </div>
          <DashboardPreview />
        </Container>
      </section>

      {/* made for */}
      <section aria-label="Made for" className="py-4">
        <Container>
          <div className="mx-auto flex w-fit max-w-full flex-wrap items-center justify-center gap-x-6 gap-y-2 rounded-2xl border bg-card px-5 py-3 text-sm text-muted-foreground shadow-xs sm:rounded-full">
            <span className="font-medium text-foreground">Made for</span>
            {MADE_FOR.map((m) => (
              <span key={m.label} className="inline-flex items-center gap-2 [&_svg]:size-4 [&_svg]:text-primary">
                {m.icon}
                {m.label}
              </span>
            ))}
          </div>
        </Container>
      </section>

      {/* features */}
      <section className="py-16 sm:py-24">
        <Container>
          <SectionHead title="Everything for the daily work of a business" description="Simple screens for the day, and clear reports when you need the big picture." />
          <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => (
              <FeatureCard key={f.title} icon={f.icon} title={f.title}>
                {f.text}
              </FeatureCard>
            ))}
          </div>
          <div className="mt-8 text-center">
            <Link href="/features" className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline">
              Explore every feature <ArrowRight className="size-4" />
            </Link>
          </div>
        </Container>
      </section>

      {/* how it works */}
      <section id="how-it-works" className="scroll-mt-20 py-16 sm:py-24">
        <Container>
          <SectionHead title="Up and running in three steps" />
          <ol className="mt-12 grid gap-5 md:grid-cols-3">
            {STEPS.map((s) => (
              <li key={s.n} className="relative rounded-2xl border bg-card p-6 shadow-xs">
                <span className="grid size-10 place-items-center rounded-xl bg-brand text-base font-semibold text-white shadow-md shadow-primary/25">{s.n}</span>
                <h3 className="mt-4 text-base font-semibold">{s.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{s.text}</p>
              </li>
            ))}
          </ol>
        </Container>
      </section>

      {/* showcase */}
      <section className="py-16 sm:py-24">
        <Container className="grid items-center gap-12 lg:grid-cols-2">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">See every order and what is still pending</h2>
            <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">
              Each sale shows the client, the date, the amount and whether it has been delivered. Open it to see every item, the quantity, the price and the total.
            </p>
            <ul className="mt-6 grid gap-3 text-sm">
              {[
                [<ClipboardList key="o" className="size-4" />, "Pending orders in one tab, ready to deliver"],
                [<MessageCircle key="w" className="size-4" />, "Price list and payment reminders on WhatsApp"],
                [<FileSpreadsheet key="f" className="size-4" />, "Print an invoice or export everything to Excel"],
                [<CalendarDays key="c" className="size-4" />, "Optional trips: vehicle, driver and route on each order"],
              ].map(([icon, text], i) => (
                <li key={i} className="flex items-center gap-3">
                  <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">{icon}</span>
                  <span>{text as string}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="grid gap-3">
            {SAMPLE.map((x) => (
              <div key={x.p} className="relative overflow-hidden rounded-xl border bg-card shadow-xs">
                <span className={cn("absolute inset-y-0 left-0 w-1", x.c)} />
                <div className="flex items-center gap-3 py-3 pr-4 pl-5">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[15px] font-semibold">{x.p}</div>
                    <div className="mt-0.5 truncate text-xs text-muted-foreground">
                      {x.d} · {x.s}
                    </div>
                  </div>
                  <div className="text-lg font-semibold tabular-nums">{x.a}</div>
                </div>
              </div>
            ))}
            <p className="text-center text-xs text-muted-foreground">Sample entries</p>
          </div>
        </Container>
      </section>

      {/* accounts */}
      <section className="py-16 sm:py-24">
        <Container className="grid items-center gap-12 lg:grid-cols-2">
          <div>
            <span className="grid size-11 place-items-center rounded-2xl bg-brand text-white shadow-md shadow-primary/25 [&_svg]:size-5">
              <Calculator />
            </span>
            <h2 className="mt-5 text-2xl font-semibold tracking-tight sm:text-3xl">Profit you can trust, worked out properly</h2>
            <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">
              Profit is not just sales minus purchases. Stock you have not sold yet is not a cost. The profit and loss statement counts only what the goods you sold cost you, and takes off returns, freight, damaged stock, expenses and staff pay.
            </p>
            <Link href="/features" className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline">
              See all reports <ArrowRight className="size-4" />
            </Link>
          </div>
          <div className="overflow-hidden rounded-3xl border bg-card shadow-xl shadow-primary/10">
            <div className="flex items-center justify-between border-b px-6 py-4">
              <span className="font-semibold">Profit and loss</span>
              <span className="text-xs text-muted-foreground">How it is worked out</span>
            </div>
            <dl className="divide-y">
              {ACCOUNTS.map((a, i) => (
                <div key={a.k} className={cn("grid gap-1 px-6 py-3.5 sm:grid-cols-[11rem_minmax(0,1fr)] sm:gap-4", i === ACCOUNTS.length - 1 && "bg-emerald-500/10")}>
                  <dt className={cn("text-sm font-medium", i === ACCOUNTS.length - 1 && "text-emerald-700 dark:text-emerald-400")}>{a.k}</dt>
                  <dd className="text-sm text-muted-foreground">{a.v}</dd>
                </div>
              ))}
            </dl>
          </div>
        </Container>
      </section>

      {/* security */}
      <section id="security" className="scroll-mt-20 py-16 sm:py-24">
        <Container>
          <SectionHead title="Built to keep your business data safe" description="Your accounts are private. Access is controlled, changes are tracked and each business is kept apart." />
          <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {SECURITY.map((s) => (
              <FeatureCard key={s.title} icon={s.icon} title={s.title}>
                {s.text}
              </FeatureCard>
            ))}
          </div>
        </Container>
      </section>

      {/* pricing */}
      <section id="pricing" className="scroll-mt-20 py-16 sm:py-24">
        <Container>
          <SectionHead title="Simple prices, everything included" description="Pick one business or up to five. Pay monthly, or yearly and get 2 months free." />
          <div className="mt-12">
            <PricingPlans />
          </div>
          <div className="mt-8 text-center">
            <Link href="/pricing" className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline">
              Compare plans and read the questions <ArrowRight className="size-4" />
            </Link>
          </div>
        </Container>
      </section>

      {/* questions */}
      <section className="py-16 sm:py-20">
        <Container>
          <SectionHead title="Common questions" />
          <div className="mt-10">
            <Faq items={HOME_FAQ} />
          </div>
        </Container>
      </section>

      <CtaBand />
    </>
  );
}
