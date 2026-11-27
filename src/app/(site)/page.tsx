import Link from "next/link";
import type { Metadata } from "next";
import {
  ArrowRight,
  BookOpen,
  Boxes,
  CalendarDays,
  Check,
  FileSpreadsheet,
  Lock,
  Route,
  ScrollText,
  ShieldCheck,
  Smartphone,
  Tag,
  Truck,
  Wallet,
} from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Container, CtaBand, Eyebrow, FeatureCard, SectionHead } from "@/components/site/blocks";
import { DashboardPreview } from "@/components/site/dashboard-preview";
import { SITE } from "@/lib/site";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: { absolute: `${SITE.name} · ${SITE.tagline}` },
  description: SITE.description,
};

const FEATURES = [
  { icon: <Truck />, title: "Truck, driver and route on every trip", text: "Note which truck was on duty, who drove it and where it went, right on the purchase or delivery entry." },
  { icon: <Tag />, title: "Fixed prices, no typing mistakes", text: "Prices live in one price list. Entries fill them in and lock them, so the amount is always right." },
  { icon: <Boxes />, title: "Stock that updates itself", text: "Purchases add stock, deliveries remove it. You are warned before you send more than you have." },
  { icon: <BookOpen />, title: "A khata for every party", text: "See what each client owes and what you owe each supplier, with a full statement and WhatsApp reminders." },
  { icon: <Wallet />, title: "Payments, cheques and expenses", text: "Cash, UPI, bank or cheque. Track cheques until they clear, and keep daily expenses and staff pay in one place." },
  { icon: <CalendarDays />, title: "Daily and monthly summary", text: "One page that shows the day or the month. Print it or save it as PDF for your accountant." },
];

const STEPS = [
  { n: "1", title: "Enter the trip", text: "Pick the party, the truck, the driver, the route and the products. Prices fill in by themselves." },
  { n: "2", title: "The system calculates", text: "Amounts, stock, balances, ageing of unpaid bills, expenses and profit update immediately." },
  { n: "3", title: "Read your numbers", text: "Open the dashboard, the daily summary or the ledger. Export to Excel or print when you need to." },
];

const SECURITY = [
  { icon: <Lock />, title: "Private logins", text: "Owner and staff accounts with different permissions. Strong passwords and lock-out after repeated wrong attempts." },
  { icon: <ScrollText />, title: "Every change is logged", text: "See who added, edited or deleted what, and what the old values were." },
  { icon: <ShieldCheck />, title: "Your data, your database", text: "Stored in your own database over encrypted connections. We do not sell or share it." },
  { icon: <Smartphone />, title: "Works on every device", text: "Use it on a phone in the godown or a computer in the office. Install it like an app." },
];

export default function HomePage() {
  return (
    <>
      {/* hero */}
      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute -top-32 -left-24 size-[30rem] rounded-full bg-[radial-gradient(closest-side,color-mix(in_oklch,var(--primary)_20%,transparent),transparent)]" />
        <div className="pointer-events-none absolute -top-20 -right-24 size-[32rem] rounded-full bg-[radial-gradient(closest-side,color-mix(in_oklch,var(--brand-2)_18%,transparent),transparent)]" />
        <Container className="relative grid items-center gap-12 py-14 sm:py-20 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:py-24">
          <div>
            <Eyebrow>Made for transport and trading businesses</Eyebrow>
            <h1 className="mt-5 text-4xl leading-[1.1] font-semibold tracking-tight sm:text-5xl">
              Enter the day&apos;s trips once. <span className="text-brand">The accounts do themselves.</span>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
              Business Manager turns daily purchases and deliveries into stock, balances, payments and profit. No spreadsheets, no manual calculations, no end-of-month panic.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/login" className={cn(buttonVariants({ size: "lg" }), "h-11 px-5 text-[15px]")}>
                Log in to your account <ArrowRight className="size-4" />
              </Link>
              <Link href="/features" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-11 px-5 text-[15px]")}>
                See all features
              </Link>
            </div>
            <ul className="mt-8 grid gap-2 text-sm text-muted-foreground sm:grid-cols-2">
              {["Fixed prices, locked on entry", "Truck and driver on every trip", "Stock updates automatically", "Works on phone and computer"].map((t) => (
                <li key={t} className="flex items-center gap-2">
                  <span className="grid size-5 place-items-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                    <Check className="size-3" />
                  </span>
                  {t}
                </li>
              ))}
            </ul>
          </div>
          <DashboardPreview />
        </Container>
      </section>

      {/* numbers */}
      <section className="border-y border-border/60 bg-card/60">
        <Container className="grid grid-cols-2 gap-6 py-8 text-center lg:grid-cols-4">
          {[
            { v: "1 entry", l: "per trip, that is all" },
            { v: "0", l: "manual calculations" },
            { v: "100%", l: "of changes logged" },
            { v: "Any device", l: "phone, tablet or PC" },
          ].map((s) => (
            <div key={s.l}>
              <div className="text-2xl font-semibold tracking-tight text-brand sm:text-3xl">{s.v}</div>
              <div className="mt-1 text-sm text-muted-foreground">{s.l}</div>
            </div>
          ))}
        </Container>
      </section>

      {/* features */}
      <section className="py-16 sm:py-24">
        <Container>
          <SectionHead
            eyebrow="Features"
            title="Everything a transport business needs, nothing it does not"
            description="Simple screens for daily work, and clear reports when you need the big picture."
          />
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
      <section id="how-it-works" className="scroll-mt-20 border-y border-border/60 bg-card/60 py-16 sm:py-24">
        <Container>
          <SectionHead eyebrow="How it works" title="From the road to the report in three steps" />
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
            <Eyebrow>Routes and trucks</Eyebrow>
            <h2 className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">Know which truck carried what, and who drove it</h2>
            <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">
              Each trip card shows the party, truck, driver and route at a glance. Open it to see every item, the quantity, the fixed price and the total.
            </p>
            <ul className="mt-6 grid gap-3 text-sm">
              {[
                [<Truck key="t" className="size-4" />, "Truck number and driver name on every purchase and delivery"],
                [<Route key="r" className="size-4" />, "From and to places picked from a list you control"],
                [<FileSpreadsheet key="f" className="size-4" />, "Print a challan or export everything to Excel"],
              ].map(([icon, text], i) => (
                <li key={i} className="flex items-center gap-3">
                  <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">{icon}</span>
                  <span>{text as string}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="grid gap-3">
            {[
              { p: "Sai Packaging Co.", d: "23 Nov 2026 · Maharashtra", t: "MH-04-KD-9012 · Ganesh More · Nashik → Surat", a: "₹12,785", c: "bg-amber-500" },
              { p: "New Ring Road Traders", d: "26 Nov 2026 · Surat", t: "GJ-05-BX-4521 · Ramesh Yadav · Surat → Bharuch", a: "₹49,215", c: "bg-blue-500" },
              { p: "Marwar Yarn Traders", d: "23 Nov 2026 · Rajasthan", t: "GJ-05-BZ-7788 · Suresh Patil · Jodhpur → Surat", a: "₹62,150", c: "bg-amber-500" },
            ].map((x) => (
              <div key={x.p} className="relative overflow-hidden rounded-xl border bg-card shadow-xs">
                <span className={cn("absolute inset-y-0 left-0 w-1", x.c)} />
                <div className="flex items-center gap-3 py-3 pr-4 pl-5">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[15px] font-semibold">{x.p}</div>
                    <div className="mt-0.5 truncate text-xs text-muted-foreground">{x.d}</div>
                    <div className="mt-0.5 truncate text-xs text-muted-foreground">{x.t}</div>
                  </div>
                  <div className="text-lg font-semibold tabular-nums">{x.a}</div>
                </div>
              </div>
            ))}
            <p className="text-center text-xs text-muted-foreground">Sample entries</p>
          </div>
        </Container>
      </section>

      {/* security */}
      <section id="security" className="scroll-mt-20 border-t border-border/60 bg-card/60 py-16 sm:py-24">
        <Container>
          <SectionHead eyebrow="Trust and security" title="Built to keep your business data safe" description="Your accounts are private. Access is controlled, changes are tracked and the data stays in your own database." />
          <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {SECURITY.map((s) => (
              <FeatureCard key={s.title} icon={s.icon} title={s.title}>
                {s.text}
              </FeatureCard>
            ))}
          </div>
        </Container>
      </section>

      <CtaBand />
    </>
  );
}
