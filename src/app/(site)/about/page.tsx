import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, Eye, Heart, Lightbulb, Target } from "lucide-react";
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

export default function AboutPage() {
  return (
    <>
      <PageHero
        eyebrow="About us"
        title="Accounting for transport businesses should not need an accountant on every trip."
        description="Business Manager started from a simple request: fill in the day's purchases and let the system do the rest."
      />

      <section className="py-14 sm:py-20">
        <Container className="grid gap-10 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
          <div className="grid gap-4 text-[15px] leading-relaxed text-muted-foreground">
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
              <Link href="/contact" className={cn(buttonVariants())}>
                Get in touch <ArrowRight className="size-4" />
              </Link>
            </div>
          </div>
          <div className="grid content-start gap-4">
            {[
              { k: "Based in", v: SITE.location },
              { k: "Built for", v: "Transport and trading businesses" },
              { k: "Works on", v: "Phone, tablet and computer" },
              { k: "Data", v: "Stored in your own database, encrypted in transit" },
            ].map((x) => (
              <div key={x.k} className="rounded-2xl border bg-card p-5 shadow-xs">
                <div className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">{x.k}</div>
                <div className="mt-1 text-base font-medium">{x.v}</div>
              </div>
            ))}
          </div>
        </Container>
      </section>

      <section className="border-y border-border/60 bg-card/60 py-14 sm:py-20">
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
      <CtaBand />
    </>
  );
}
