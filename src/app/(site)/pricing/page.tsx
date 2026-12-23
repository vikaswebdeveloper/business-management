import Link from "next/link";
import type { Metadata } from "next";
import { BadgeIndianRupee, CalendarClock, Check, CreditCard, RefreshCw, ShieldCheck } from "lucide-react";
import { Container, CtaBand, Faq, SectionHead } from "@/components/site/blocks";
import { PricingPlans } from "@/components/site/pricing-plans";
import { GRACE_DAYS } from "@/lib/plans";
import { getSiteInfo } from "@/lib/site-settings";

export async function generateMetadata(): Promise<Metadata> {
  const info = await getSiteInfo();
  return {
    title: "Pricing",
    description: `Simple pricing for ${info.name}: pay monthly or yearly, for one business or five. No set-up fee.`,
  };
}

const INCLUDED = [
  "Sales, orders, purchases, payments, expenses and returns",
  "Price list, stock value, client and supplier balances",
  "Profit and loss with cost of goods sold, staff and expenses",
  "Daily summary, dashboard and payment ageing",
  "Optional trips with vehicle, driver and route",
  "Owner and staff logins, with a log of every change",
  "Printable bills and statements, Excel export",
  "Works on phone, tablet and computer; install it like an app",
];

const PROMISES = [
  { icon: <BadgeIndianRupee />, title: "No set-up fee", text: "The price you see is all you pay. No extra charges per login or per entry." },
  { icon: <CreditCard />, title: "Pay your way", text: "UPI, cards or net banking through Razorpay, a secure Indian payment gateway." },
  { icon: <RefreshCw />, title: "Renew, never lose days", text: "Renew early and the new time is added after your current plan ends." },
  { icon: <ShieldCheck />, title: "Nothing is ever deleted", text: "If a plan ends, your records stay safe. Renew and everything is back." },
];

const FAQ = [
  { q: "Is there a free trial?", a: <>You can try the full app right now with the demo account shown on the <Link className="text-primary hover:underline" href="/login">login page</Link>. It has sample data and is refreshed every week.</> },
  { q: "How do I pay?", a: "Choose a plan after creating your account and pay with UPI, a card or net banking through Razorpay. Your plan starts as soon as the payment is confirmed." },
  { q: "Can I switch between monthly and yearly?", a: "Yes. Each time you renew you can choose monthly or yearly for the same pack. Yearly costs the same as 10 months." },
  {
    q: "Can I buy a bigger or smaller pack later?",
    a: <>Once you have a pack you renew that pack, so you are never charged twice for overlapping plans. To move to a bigger or smaller pack, <Link className="text-primary hover:underline" href="/support#write">write to us</Link> and we will change it for you.</>,
  },
  { q: "What happens when my plan ends?", a: `For ${GRACE_DAYS} days you can still log in and view everything, but not add entries. After that, logins close until you renew. Nothing is deleted; renew and you carry on where you left off.` },
  { q: "Do I need to install anything?", a: "No. It works in any modern browser. On a phone you can also add it to your home screen and open it like an app." },
  { q: "Who can see my data?", a: <>Only the logins you create. Each business is kept apart, and even we, the service provider, do not look into your entries. See <Link className="text-primary hover:underline" href="/security">Security</Link> and <Link className="text-primary hover:underline" href="/privacy">Privacy</Link>.</> },
];

const STEPS = [
  { icon: <Check />, title: "Create your account", text: "Sign up with your email and confirm it." },
  { icon: <CreditCard />, title: "Pick a plan and pay", text: "Monthly or yearly, one business or five." },
  { icon: <CalendarClock />, title: "Renew when it is due", text: "The app shows a reminder in the last week. Renew the same pack in a click." },
];

export default function PricingPage() {
  return (
    <>
      <section className="relative overflow-hidden">
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[34rem] bg-[radial-gradient(50rem_24rem_at_50%_0%,color-mix(in_oklch,var(--primary)_14%,transparent),transparent_70%)]" />
        <Container className="pt-28 pb-6 text-center sm:pt-36">
          <h1 className="mx-auto max-w-3xl text-4xl leading-tight font-semibold tracking-tight sm:text-5xl">
            Simple prices. <span className="text-brand">Everything included.</span>
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">
            Choose how many businesses you run, then pay monthly or yearly. Paying yearly gives you 2 months free. Prices are in Indian rupees.
          </p>
        </Container>
      </section>

      <Container className="py-10" >
        <div data-pricing>
          <PricingPlans />
        </div>
      </Container>

      <section className="py-14">
        <Container>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {PROMISES.map((p) => (
              <div key={p.title} className="rounded-2xl border bg-card p-5 shadow-xs">
                <span className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary [&_svg]:size-5">{p.icon}</span>
                <h3 className="mt-3 text-[15px] font-semibold">{p.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{p.text}</p>
              </div>
            ))}
          </div>
        </Container>
      </section>

      <section className="py-14">
        <Container>
          <div className="overflow-hidden rounded-3xl border bg-card shadow-sm">
            <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
              <div className="bg-brand p-8 text-white sm:p-10">
                <h2 className="text-2xl font-semibold tracking-tight">Every plan includes</h2>
                <p className="mt-3 text-[15px] text-white/85">No features held back. The only difference between plans is how many businesses you can run.</p>
                <ol className="mt-8 grid gap-5">
                  {STEPS.map((s, i) => (
                    <li key={s.title} className="flex gap-4">
                      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-white/15 text-sm font-semibold">{i + 1}</span>
                      <div>
                        <div className="font-medium">{s.title}</div>
                        <div className="text-sm text-white/80">{s.text}</div>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
              <ul className="grid content-center gap-3.5 p-8 sm:grid-cols-2 sm:p-10">
                {INCLUDED.map((t) => (
                  <li key={t} className="flex items-start gap-2.5 text-sm">
                    <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
                      <Check className="size-3.5" />
                    </span>
                    {t}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </Container>
      </section>

      <section className="py-14">
        <Container>
          <SectionHead title="Questions about plans" description="If something is not answered here, write to us. We reply on working days." />
          <div className="mt-10">
            <Faq items={FAQ} />
          </div>
        </Container>
      </section>

      <CtaBand title="Try it before you buy" text="Open the demo account from the login page and look around. When you are ready, create your own account in a minute." />
    </>
  );
}
