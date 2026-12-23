import Link from "next/link";
import type { Metadata } from "next";
import { Clock, KeyRound, LifeBuoy, Mail, MapPin, MessageCircle, Phone, ShieldAlert } from "lucide-react";
import { Container, FeatureCard, PageHero, SectionHead } from "@/components/site/blocks";
import { EnquiryForm } from "@/components/site/enquiry-form";
import { getSiteInfo, whatsappLink } from "@/lib/site-settings";

export async function generateMetadata(): Promise<Metadata> {
  const info = await getSiteInfo();
  return {
    title: "Support",
    description: `How to get help with ${info.name}: before you ask, how to reach us and what to do if you are locked out.`,
  };
}

export default async function SupportPage() {
  const info = await getSiteInfo();
  const wa = whatsappLink(info, `Hello, I need help with ${info.name}.`);
  const methods: { icon: React.ReactNode; k: string; v: string; href?: string; tint: string }[] = [
    { icon: <Mail />, k: "Email", v: info.email, href: `mailto:${info.email}`, tint: "bg-blue-500/12 text-blue-600 dark:text-blue-400" },
    { icon: <Phone />, k: "Phone", v: info.phone, href: `tel:${info.phone.replace(/[^\d+]/g, "")}`, tint: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400" },
    ...(wa ? [{ icon: <MessageCircle />, k: "WhatsApp", v: "Message us", href: wa, tint: "bg-green-500/12 text-green-600 dark:text-green-400" }] : []),
    ...(info.hours ? [{ icon: <Clock />, k: "Hours", v: info.hours, tint: "bg-amber-500/12 text-amber-600 dark:text-amber-400" }] : []),
    { icon: <MapPin />, k: info.address ? "Address" : "Based in", v: info.address || info.location, tint: "bg-violet-500/12 text-violet-600 dark:text-violet-400" },
  ];
  const lockout = [
    "You type a wrong password five times in a row and the account locks for 15 minutes. Wait, then try again.",
    "If you are the account holder, use \"Forgot password\" on the login page. If you log in to one business, ask your administrator to set a new password.",
    "If the owner is locked out, contact support with your login email. We will verify and help you reset it.",
  ];
  const before = [
    "Open Help and look for your question.",
    "Note what you were doing and any message you saw on the screen.",
    "Take a screenshot if you can. Do not include passwords.",
  ];
  return (
    <>
      <PageHero
        title="Help when you need it"
        description="Support is direct: write or call and a person answers. You can also send us a message below."
        icon={<LifeBuoy />}
      />

      <section className="pb-16 sm:pb-20">
        <Container className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {methods.map((c) => {
            const inner = (
              <>
                <span className={`grid size-12 shrink-0 place-items-center rounded-2xl [&_svg]:size-5 ${c.tint}`}>{c.icon}</span>
                <span className="min-w-0">
                  <span className="block text-xs font-semibold tracking-wider text-muted-foreground uppercase">{c.k}</span>
                  <span className="mt-0.5 block text-[15px] font-medium break-words">{c.v}</span>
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
        </Container>
      </section>

      <section id="write" className="scroll-mt-28 pb-16 sm:pb-20">
        <Container>
          <div className="mx-auto max-w-2xl rounded-3xl border bg-card p-6 shadow-sm shadow-primary/5 sm:p-8">
            <h2 className="text-xl font-semibold tracking-tight">Write to us</h2>
            <p className="mt-1 mb-5 text-sm text-muted-foreground">Questions about the app, a custom plan or anything else. We reply by email.</p>
            <EnquiryForm />
          </div>
        </Container>
      </section>

      <section className="pb-16 sm:pb-20">
        <Container className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-3xl border bg-card p-6 shadow-sm shadow-primary/5 sm:p-8">
            <span className="grid size-11 place-items-center rounded-2xl bg-brand text-white shadow-md shadow-primary/25">
              <KeyRound className="size-5" />
            </span>
            <h2 className="mt-4 text-xl font-semibold tracking-tight">Locked out or forgot a password?</h2>
            <ol className="mt-4 grid gap-3 text-[15px] leading-relaxed text-muted-foreground">
              {lockout.map((t, i) => (
                <li key={t} className="flex gap-3">
                  <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-primary/10 text-xs font-semibold text-primary">{i + 1}</span>
                  {t}
                </li>
              ))}
            </ol>
          </div>
          <div className="rounded-3xl border bg-card p-6 shadow-sm shadow-primary/5 sm:p-8">
            <span className="grid size-11 place-items-center rounded-2xl bg-brand text-white shadow-md shadow-primary/25">
              <LifeBuoy className="size-5" />
            </span>
            <h2 className="mt-4 text-xl font-semibold tracking-tight">Before you get in touch</h2>
            <ul className="mt-4 grid gap-3 text-[15px] leading-relaxed text-muted-foreground">
              {before.map((t) => (
                <li key={t} className="flex gap-3">
                  <span className="mt-2 size-1.5 shrink-0 rounded-full bg-primary" />
                  {t}
                </li>
              ))}
            </ul>
            <Link href="/help" className="mt-5 inline-flex text-sm font-medium text-primary hover:underline">
              Open Help and FAQ
            </Link>
          </div>
        </Container>
      </section>

      <section className="pb-16 sm:pb-24">
        <Container>
          <SectionHead title="Tell us privately first" description="If you notice something that looks unsafe, please email us instead of posting it publicly. We will look at it quickly." />
          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            <FeatureCard icon={<ShieldAlert />} title="Report a security issue">
              Email {info.email} with the subject &quot;Security&quot;. Describe what you saw and the page it happened on.
            </FeatureCard>
            <FeatureCard icon={<MailIcon />} title="What we do next">
              We confirm we got it, fix it and tell you when it is done. Read more on the{" "}
              <Link className="font-medium text-primary hover:underline" href="/security">
                security page
              </Link>
              .
            </FeatureCard>
          </div>
        </Container>
      </section>
    </>
  );
}

function MailIcon() {
  return <Mail />;
}
