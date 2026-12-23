"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Building2, Check, Layers, MessageCircle, Sparkles } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { PLANS, rupeesText } from "@/lib/plans";
import { cn } from "@/lib/utils";

type Period = "month" | "year";

const GROUPS = [
  {
    businesses: 1,
    title: "Single business",
    blurb: "For one shop, trading, wholesale or distribution business.",
    icon: <Building2 />,
    points: ["1 business with its own books", "Logins for the owner and staff", "Sales, purchases, stock, payments and expenses", "Profit and loss, balances, daily summary", "Print bills, export to Excel"],
  },
  {
    businesses: 5,
    title: "Up to 5 businesses",
    blurb: "For owners who run several businesses and want each kept separate.",
    icon: <Layers />,
    featured: true,
    points: ["Up to 5 businesses, each kept apart", "Switch between them from one login", "Separate owner and staff logins for each", "Everything in the single business plan", "One bill for all your businesses"],
  },
];

const monthlyOf = (n: number) => PLANS.find((p) => p.businesses === n && p.months === 1)!;
const yearlyOf = (n: number) => PLANS.find((p) => p.businesses === n && p.months === 12)!;

function PeriodSwitch({ period, onChange }: { period: Period; onChange: (p: Period) => void }) {
  const opt = (p: Period, label: React.ReactNode) => (
    <button
      type="button"
      role="radio"
      aria-checked={period === p}
      data-period={p}
      onClick={() => onChange(p)}
      className={cn(
        "relative inline-flex h-10 items-center gap-2 rounded-full px-5 text-sm font-medium transition-colors",
        period === p ? "bg-brand text-white shadow-md shadow-primary/25" : "text-muted-foreground hover:text-foreground",
      )}
    >
      {label}
    </button>
  );
  return (
    <div role="radiogroup" aria-label="Billing period" className="mx-auto flex w-fit items-center gap-1 rounded-full border bg-card p-1 shadow-sm">
      {opt("month", "Monthly")}
      {opt("year", (
        <>
          Yearly
          <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", period === "year" ? "bg-white/20 text-white" : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400")}>
            2 months free
          </span>
        </>
      ))}
    </div>
  );
}

/** The plan cards of the pricing page and the home page. Every price stays on screen in both views. */
export function PricingPlans({ cta = "/signup" }: { cta?: string }) {
  const [period, setPeriod] = useState<Period>("year");
  return (
    <div className="grid gap-8">
      <PeriodSwitch period={period} onChange={setPeriod} />
      <div className="grid items-stretch gap-6 lg:grid-cols-3">
        {GROUPS.map((g) => {
          const m = monthlyOf(g.businesses);
          const y = yearlyOf(g.businesses);
          const saved = m.pricePaise * 12 - y.pricePaise;
          const main = period === "month" ? m : y;
          const perMonth = Math.round(y.pricePaise / 12);
          return (
            <section
              key={g.title}
              data-plan-card={g.businesses}
              className={cn(
                "relative flex flex-col rounded-3xl border bg-card p-7 shadow-sm transition-shadow hover:shadow-xl hover:shadow-primary/5 sm:p-8",
                g.featured && "border-transparent shadow-xl shadow-primary/15 [background:linear-gradient(var(--card),var(--card))_padding-box,var(--brand-gradient)_border-box] [border-width:2px] lg:-my-3 lg:py-10",
              )}
            >
              {g.featured && (
                <span className="absolute -top-3.5 left-1/2 inline-flex -translate-x-1/2 items-center gap-1 rounded-full bg-brand px-3 py-1 text-xs font-semibold text-white shadow-md shadow-primary/30">
                  <Sparkles className="size-3.5" /> Best value
                </span>
              )}
              <div className="flex items-center gap-3">
                <span className="grid size-11 place-items-center rounded-2xl bg-brand text-white shadow-md shadow-primary/25 [&_svg]:size-5">{g.icon}</span>
                <div>
                  <h3 className="text-lg font-semibold">{g.title}</h3>
                  <p className="text-xs text-muted-foreground">{g.businesses === 1 ? "1 business" : `Up to ${g.businesses} businesses`}</p>
                </div>
              </div>
              <p className="mt-4 text-sm leading-relaxed text-muted-foreground">{g.blurb}</p>

              <div className="mt-6 rounded-2xl bg-muted/50 p-5">
                <div className="flex items-baseline gap-1.5">
                  <span className="text-4xl font-bold tracking-tight tabular-nums sm:text-5xl" data-price>
                    {rupeesText(main.pricePaise)}
                  </span>
                  <span className="text-sm text-muted-foreground">/ {period}</span>
                </div>
                {period === "year" ? (
                  <>
                    <p className="mt-2 text-sm">
                      Works out to <strong>{rupeesText(perMonth)}</strong> a month.{" "}
                      <span className="font-medium text-emerald-700 dark:text-emerald-400">You save {rupeesText(saved)}.</span>
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">or {rupeesText(m.pricePaise)} month to month</p>
                  </>
                ) : (
                  <>
                    <p className="mt-2 text-sm">Pay one month at a time. Stop whenever you like.</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      or {rupeesText(y.pricePaise)} a year <span className="text-emerald-700 dark:text-emerald-400">(2 months free)</span>
                    </p>
                  </>
                )}
                {g.businesses > 1 && <p className="mt-2 text-xs text-muted-foreground">That is {rupeesText(Math.round(main.pricePaise / g.businesses))} per business.</p>}
              </div>

              <ul className="mt-6 grid flex-1 content-start gap-2.5 text-sm">
                {g.points.map((t) => (
                  <li key={t} className="flex items-start gap-2.5">
                    <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
                      <Check className="size-3.5" />
                    </span>
                    {t}
                  </li>
                ))}
              </ul>
              <Link href={cta} className={cn(buttonVariants({ size: "lg", variant: g.featured ? "default" : "outline" }), "mt-8 h-12 w-full text-[15px]", g.featured && "bg-brand shadow-lg shadow-primary/25")}>
                Start with this plan <ArrowRight className="size-4" />
              </Link>
            </section>
          );
        })}

        <section className="relative flex flex-col overflow-hidden rounded-3xl border bg-card p-7 shadow-sm sm:p-8">
          <div className="pointer-events-none absolute -top-16 -right-16 size-48 rounded-full bg-primary/5" />
          <div className="relative flex items-center gap-3">
            <span className="grid size-11 place-items-center rounded-2xl bg-foreground text-background [&_svg]:size-5">
              <MessageCircle />
            </span>
            <div>
              <h3 className="text-lg font-semibold">Custom</h3>
              <p className="text-xs text-muted-foreground">More than 5 businesses</p>
            </div>
          </div>
          <p className="relative mt-4 text-sm leading-relaxed text-muted-foreground">For groups with many businesses, or anyone who needs a hand getting started.</p>
          <div className="relative mt-6 rounded-2xl bg-muted/50 p-5">
            <span className="text-4xl font-bold tracking-tight sm:text-5xl">Let&apos;s talk</span>
            <p className="mt-2 text-sm">Tell us what you need and we will suggest a price.</p>
          </div>
          <ul className="relative mt-6 grid flex-1 content-start gap-2.5 text-sm">
            {["As many businesses as you need", "Help moving your old records", "Reports set up for your business", "Everything in the other plans"].map((t) => (
              <li key={t} className="flex items-start gap-2.5">
                <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
                  <Check className="size-3.5" />
                </span>
                {t}
              </li>
            ))}
          </ul>
          <Link href="/support#write" className={cn(buttonVariants({ size: "lg", variant: "outline" }), "relative mt-8 h-12 w-full text-[15px]")}>
            Contact us
          </Link>
        </section>
      </div>
    </div>
  );
}
