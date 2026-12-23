import Link from "next/link";
import type { Metadata } from "next";
import { ClipboardList, Database, Eye, Fingerprint, Globe, KeyRound, Lock, ShieldCheck, Users } from "lucide-react";
import { Container, CtaBand, FeatureCard, PageHero, SectionHead } from "@/components/site/blocks";
import { getSiteInfo } from "@/lib/site-settings";

export async function generateMetadata(): Promise<Metadata> {
  const info = await getSiteInfo();
  return {
    title: "Security",
    description: `How ${info.name} protects your business data: logins, passwords, access control, the activity log and encrypted storage.`,
  };
}

const PROTECTIONS = [
  { icon: <KeyRound />, title: "Strong passwords", text: "Passwords need 10 or more characters with letters and numbers, are checked against common passwords and are stored only as a slow one-way hash." },
  { icon: <Fingerprint />, title: "Guess-proof logins", text: "Five wrong attempts lock an account for 15 minutes. Repeated attempts from one network address are limited too. Errors never reveal whether the email or the password was wrong." },
  { icon: <Users />, title: "Administrator, owner and staff", text: "Staff can add entries only. Editing, deleting, reports, settings and users are for owners. Only the administrator can switch between businesses. All of this is checked on the server for every action." },
  { icon: <ClipboardList />, title: "A log of every change", text: "Every add, edit, delete and login is recorded with who, when, and the old and new values." },
  { icon: <Database />, title: "Each business kept apart", text: "Every record belongs to one business and every query is limited to it, so one business can never see another's data. The database is reached over an encrypted connection, and queries are parameterised so injected text cannot run." },
  { icon: <Globe />, title: "Safe in the browser", text: "Security headers, a strict content policy, protected cookies and escaped output guard against scripts, framing and cross-site attacks." },
  { icon: <Lock />, title: "Sessions you control", text: "A login lasts 30 days on that device. Signing out, changing a password or deactivating a user ends their sessions straight away." },
  { icon: <Eye />, title: "Private by default", text: "Every page behind the login is hidden from search engines. Exports and print pages need a login too." },
];

const YOU = [
  "Give each person their own login. Never share one.",
  "Use a different password for this system than anywhere else.",
  "Deactivate a login the day someone leaves.",
  "Always log out on a shared computer.",
  "Keep an Excel export of ledger and payments now and then as an extra backup.",
  "Tell us straight away if you think a password was seen by someone else.",
];

export default async function SecurityPage() {
  const info = await getSiteInfo();
  return (
    <>
      <PageHero
        title="Your accounts are private, and we work to keep them that way"
        description="Here is what protects your business data, and what we ask of you in return."
        icon={<ShieldCheck />}
      />

      <section className="pb-16 sm:pb-24">
        <Container>
          <SectionHead title="Eight layers of protection" center={false} />
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {PROTECTIONS.map((p) => (
              <FeatureCard key={p.title} icon={p.icon} title={p.title}>
                {p.text}
              </FeatureCard>
            ))}
          </div>
        </Container>
      </section>

      <section className="pb-16 sm:pb-24">
        <Container className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
          <SectionHead
            center={false}
            title="Six habits that keep it safe"
            description="Good security is shared. These habits matter as much as any technology."
          />
          <ul className="grid gap-3">
            {YOU.map((t) => (
              <li key={t} className="flex items-start gap-3 rounded-2xl border bg-card p-4 shadow-xs">
                <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
                  <ShieldCheck className="size-3.5" />
                </span>
                <span className="text-[15px]">{t}</span>
              </li>
            ))}
          </ul>
        </Container>
      </section>

      <section className="pb-16 sm:pb-24">
        <Container>
          <div className="rounded-3xl border bg-card p-8 shadow-sm shadow-primary/5 sm:p-10">
            <h2 className="text-xl font-semibold tracking-tight">Found a problem?</h2>
            <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-muted-foreground">
              If you notice something that looks unsafe, please tell us privately at{" "}
              <a className="font-medium text-primary hover:underline" href={`mailto:${info.email}`}>
                {info.email}
              </a>{" "}
              before sharing it with anyone else. See also our{" "}
              <Link className="font-medium text-primary hover:underline" href="/privacy">
                privacy policy
              </Link>{" "}
              and{" "}
              <Link className="font-medium text-primary hover:underline" href="/support">
                support page
              </Link>
              .
            </p>
          </div>
        </Container>
      </section>
      <CtaBand />
    </>
  );
}
