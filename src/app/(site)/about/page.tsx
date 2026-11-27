import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, Building2, Calculator, Eye, Heart, Lightbulb, Quote, Target, Truck, UserCog, Users, Warehouse } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Container, CtaBand, FeatureCard, PageHero, SectionHead } from "@/components/site/blocks";
import { SITE } from "@/lib/site";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "About us",
  description: `Why ${SITE.name} exists and what we believe: accounting for transport businesses should be simple.`,
};

const VALUES = [
  { icon: <Lightbulb />, title: "Simple first", text: "If a screen needs a manual, it is too complicated. We remove steps instead of adding features." },
  { icon: <Target />, title: "Correct by design", text: "Fixed prices, exact money maths and automatic totals mean fewer mistakes at the end of the day." },
  { icon: <Eye />, title: "Nothing hidden", text: "Every change is logged. You can always see who did what, and what it was before." },
  { icon: <Heart />, title: "Respect for your data", text: "Your accounts belong to you. They are private, they are backed by your own database and we never sell them." },
];

const AUDIENCE = [
  { icon: <UserCog />, who: "Owners", text: "See sales, costs, cash and profit without waiting for the month end." },
  { icon: <Warehouse />, who: "Godown staff", text: "Enter purchases and deliveries in seconds, with prices already filled in." },
  { icon: <Truck />, who: "Dispatch", text: "Record the truck, the driver and the route on every trip." },
  { icon: <Calculator />, who: "Accountants", text: "Get a clean daily or monthly summary, ready to print or export." },
];

const STORY = [
  { n: "1", title: "The problem", text: "Notebooks, spreadsheets and calculators. Mistakes found only at the end of the month." },
  { n: "2", title: "The request", text: "Enter the day's purchases once. Let the system work out everything else." },
  { n: "3", title: "The result", text: "Fixed prices, trips with truck and driver, stock, balances and profit, always up to date." },
];

const FACTS = [
  { k: "Based in", v: SITE.location },
  { k: "Built for", v: "Transport and trading businesses" },
  { k: "Works on", v: "Phone, tablet and computer" },
  { k: "Data", v: "Kept in your own database, encrypted in transit" },
];

export default function AboutPage() {
  return (
    <>
      <PageHero
        eyebrow="About us"
        title="Accounting for transport businesses should not need an accountant on every trip."
        description="Business Manager started from a simple request: fill in the day's purchases and let the system do the rest."
        icon={<Building2 />}
        chips={["Made in Surat", "Transport and trading", "Fixed prices", "Every change logged"]}
      />

      <section className="pb-16 sm:pb-24">
        <Container className="grid gap-10 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
          <div className="grid content-start gap-4 text-[15px] leading-relaxed text-muted-foreground">
            <h2 className="text-2xl font-semibold tracking-tight text-foreground">Our story</h2>
            <p>
              A transport and trading business in {SITE.location.split(",")[0]} sends goods from one place to another by truck every day. Product prices are fixed, but the paperwork was not: notebooks, spreadsheets and calculators, with mistakes found only at month end.
            </p>
            <p>
              The owner wanted one thing: <strong className="text-foreground">a system where the day&apos;s purchases and deliveries are entered once and everything else is worked out automatically</strong>. Stock, what each client owes, what is owed to suppliers, expenses, staff pay and profit.
            </p>
            <p>
              So we built exactly that. A price list that locks prices, entries that remember the truck and the driver, and reports that are always up to date. Because needs change, anything that may change, such as places, categories and payment modes, can be edited in Settings.
            </p>
            <div className="mt-2 flex flex-wrap gap-3">
              <Link href="/features" className={cn(buttonVariants({ variant: "outline" }))}>
                See what it does
              </Link>
              <Link href="/support" className={cn(buttonVariants())}>
                Get support <ArrowRight className="size-4" />
              </Link>
            </div>
          </div>
          <div className="grid content-start gap-4">
            <ol className="relative grid gap-5 rounded-3xl border bg-card p-6 shadow-sm shadow-primary/5 sm:p-7">
              <span aria-hidden className="absolute top-9 bottom-9 left-[2.15rem] w-px bg-border sm:left-[2.4rem]" />
              {STORY.map((s) => (
                <li key={s.n} className="relative flex gap-4">
                  <span className="relative z-10 grid size-9 shrink-0 place-items-center rounded-full bg-brand text-sm font-semibold text-white shadow-md shadow-primary/25">{s.n}</span>
                  <div>
                    <div className="font-semibold">{s.title}</div>
                    <p className="mt-0.5 text-sm text-muted-foreground">{s.text}</p>
                  </div>
                </li>
              ))}
            </ol>
            <dl className="grid gap-px overflow-hidden rounded-3xl border bg-border sm:grid-cols-2">
              {FACTS.map((x) => (
                <div key={x.k} className="bg-card p-4">
                  <dt className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">{x.k}</dt>
                  <dd className="mt-1 text-sm font-medium">{x.v}</dd>
                </div>
              ))}
            </dl>
          </div>
        </Container>
      </section>

      <section className="pb-16 sm:pb-24">
        <Container>
          <SectionHead eyebrow="Who it is for" title="Made for everyone who touches a trip" description="Each person sees what they need and nothing more." />
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {AUDIENCE.map((a) => (
              <FeatureCard key={a.who} icon={a.icon} title={a.who}>
                {a.text}
              </FeatureCard>
            ))}
          </div>
        </Container>
      </section>

      <section className="pb-16 sm:pb-24">
        <Container>
          <SectionHead eyebrow="What we believe" title="Four ideas behind every screen" />
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {VALUES.map((v) => (
              <FeatureCard key={v.title} icon={v.icon} title={v.title}>
                {v.text}
              </FeatureCard>
            ))}
          </div>
        </Container>
      </section>

      <section className="pb-16 sm:pb-24">
        <Container>
          <figure className="relative overflow-hidden rounded-3xl border bg-card p-8 shadow-sm shadow-primary/5 sm:p-12">
            <Quote className="absolute top-6 right-8 size-16 text-primary/10" aria-hidden />
            <blockquote className="relative max-w-3xl text-xl leading-relaxed font-medium tracking-tight sm:text-2xl">
              Our promise is simple: less typing, fewer mistakes and numbers you can trust, every single day.
            </blockquote>
            <figcaption className="relative mt-5 flex items-center gap-3 text-sm text-muted-foreground">
              <span className="grid size-9 place-items-center rounded-full bg-primary/10 text-primary">
                <Users className="size-4" />
              </span>
              The {SITE.name} team
            </figcaption>
          </figure>
        </Container>
      </section>
      <CtaBand />
    </>
  );
}
