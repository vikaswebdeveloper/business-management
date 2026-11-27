import type { Metadata } from "next";
import { ChevronDown, Clock, Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import { Container, PageHero } from "@/components/site/blocks";
import { ContactForm } from "@/components/site/contact-form";
import { SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: "Contact us",
  description: `Talk to the ${SITE.name} team. Email, call or WhatsApp us.`,
};

const FAQ = [
  { q: "Who can log in?", a: "Only people the owner has added in Settings. There is no public sign-up. The owner has full access; staff can add daily entries only." },
  { q: "Can it work on my phone?", a: "Yes. It works in any modern browser and can be installed on a phone like an app." },
  { q: "Can we change prices, places and categories?", a: "Yes. The price list, places, expense categories, payment modes and more are all editable in Settings." },
  { q: "Where is our data kept?", a: "In your own database, over encrypted connections. See the privacy policy for the details." },
  { q: "I forgot my password.", a: "Ask the owner to set a new one for you in Settings, Users. Owners can contact us if they are locked out." },
];

export default function ContactPage() {
  const wa = `https://wa.me/${SITE.whatsapp}?text=${encodeURIComponent("Hello, I would like to know more about Business Manager.")}`;
  const cards = [
    { icon: <Mail />, k: "Email", v: SITE.email, href: `mailto:${SITE.email}` },
    { icon: <Phone />, k: "Phone", v: SITE.phone, href: `tel:${SITE.phone.replace(/\s/g, "")}` },
    { icon: <MessageCircle />, k: "WhatsApp", v: "Chat with us", href: wa },
    { icon: <MapPin />, k: "Address", v: SITE.address },
    { icon: <Clock />, k: "Hours", v: SITE.hours },
  ];
  return (
    <>
      <PageHero eyebrow="Contact" title="We would love to hear from you" description="Questions, a demo, or help with your account. Choose whatever is easiest." />
      <section className="py-14 sm:py-20">
        <Container className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
          <div className="grid content-start gap-3">
            {cards.map((c) => {
              const inner = (
                <>
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary [&_svg]:size-5">{c.icon}</span>
                  <span className="min-w-0">
                    <span className="block text-xs font-semibold tracking-wider text-muted-foreground uppercase">{c.k}</span>
                    <span className="block text-[15px] font-medium break-words">{c.v}</span>
                  </span>
                </>
              );
              const cls = "flex items-center gap-4 rounded-2xl border bg-card p-4 shadow-xs";
              return c.href ? (
                <a
                  key={c.k}
                  href={c.href}
                  target={c.href.startsWith("http") ? "_blank" : undefined}
                  rel={c.href.startsWith("http") ? "noreferrer" : undefined}
                  className={`${cls} transition-all hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-md motion-reduce:transition-none`}
                >
                  {inner}
                </a>
              ) : (
                <div key={c.k} className={cls}>
                  {inner}
                </div>
              );
            })}
          </div>
          <ContactForm />
        </Container>
      </section>

      <section className="border-t border-border/60 bg-card/60 py-14 sm:py-20">
        <Container className="max-w-3xl">
          <h2 className="text-2xl font-semibold tracking-tight">Frequently asked questions</h2>
          <div className="mt-6 grid gap-3">
            {FAQ.map((f) => (
              <details key={f.q} className="group rounded-2xl border bg-card px-5 py-4 shadow-xs open:border-primary/30 open:shadow-md">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[15px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring/60 [&::-webkit-details-marker]:hidden">
                  {f.q}
                  <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
                </summary>
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{f.a}</p>
              </details>
            ))}
          </div>
        </Container>
      </section>
    </>
  );
}
