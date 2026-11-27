import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function Container({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("mx-auto w-full max-w-6xl px-4 sm:px-6", className)}>{children}</div>;
}

export function Eyebrow({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/8 px-3 py-1 text-xs font-medium text-primary">
      <span className="size-1.5 rounded-full bg-brand" />
      {children}
    </span>
  );
}

export function SectionHead({
  eyebrow,
  title,
  description,
  center = true,
}: {
  eyebrow?: string;
  title: React.ReactNode;
  description?: string;
  center?: boolean;
}) {
  return (
    <div className={cn("max-w-2xl", center && "mx-auto text-center")}>
      {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
      <h2 className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h2>
      {description && <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">{description}</p>}
    </div>
  );
}

export function FeatureCard({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <div className="group relative overflow-hidden rounded-2xl border bg-card p-5 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-lg hover:shadow-primary/5 motion-reduce:transition-none motion-reduce:hover:translate-y-0">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(12rem_8rem_at_100%_0%,color-mix(in_oklch,var(--primary)_9%,transparent),transparent_70%)] opacity-0 transition-opacity group-hover:opacity-100" />
      <span className="relative grid size-10 place-items-center rounded-xl bg-brand text-white shadow-md shadow-primary/25 [&_svg]:size-5">{icon}</span>
      <h3 className="relative mt-4 text-base font-semibold">{title}</h3>
      <p className="relative mt-1.5 text-sm leading-relaxed text-muted-foreground">{children}</p>
    </div>
  );
}

/** Header of inner pages (Features, Help, About ...). The background behind it is the same on every page. */
export function PageHero({
  eyebrow,
  title,
  description,
  icon,
  chips,
}: {
  eyebrow: string;
  title: React.ReactNode;
  description?: string;
  icon?: React.ReactNode;
  chips?: string[];
}) {
  return (
    <section className="relative">
      <Container className="relative grid items-center gap-10 pt-28 pb-12 sm:pt-32 sm:pb-16 lg:grid-cols-[minmax(0,1fr)_auto]">
        <div>
          <Eyebrow>{eyebrow}</Eyebrow>
          <h1 className="mt-4 max-w-3xl text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>
          {description && <p className="mt-4 max-w-2xl text-base leading-relaxed text-muted-foreground">{description}</p>}
          {chips && (
            <ul className="mt-6 flex flex-wrap gap-2">
              {chips.map((c) => (
                <li key={c} className="rounded-full border bg-card/80 px-3 py-1 text-xs font-medium text-muted-foreground">
                  {c}
                </li>
              ))}
            </ul>
          )}
        </div>
        {icon && (
          <div aria-hidden className="relative mr-6 hidden size-44 shrink-0 lg:block">
            <div className="absolute inset-0 rounded-[2.5rem] border bg-card/70 shadow-xl shadow-primary/10" />
            <div className="absolute inset-3 rounded-[2rem] border border-dashed border-primary/30" />
            <div className="absolute inset-0 grid place-items-center">
              <span className="grid size-20 place-items-center rounded-3xl bg-brand text-white shadow-lg shadow-primary/30 [&_svg]:size-9">{icon}</span>
            </div>
            <span className="absolute -top-3 -right-3 size-6 rounded-full bg-brand-2/80" />
            <span className="absolute -bottom-2 -left-2 size-4 rounded-full bg-primary/60" />
          </div>
        )}
      </Container>
    </section>
  );
}

export function CtaBand({
  title = "Ready to simplify your accounts?",
  text = "Log in and enter today's first trip. Everything else is calculated for you.",
}: {
  title?: string;
  text?: string;
}) {
  return (
    <section className="py-16 sm:py-20">
      <Container>
        <div className="relative overflow-hidden rounded-3xl bg-brand px-6 py-12 text-center text-white shadow-xl shadow-primary/25 sm:px-12">
          <div className="pointer-events-none absolute -top-20 -right-10 size-72 rounded-full bg-white/10" />
          <div className="pointer-events-none absolute -bottom-24 -left-10 size-72 rounded-full bg-white/10" />
          <h2 className="relative text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h2>
          <p className="relative mx-auto mt-3 max-w-xl text-[15px] text-white/85">{text}</p>
          <div className="relative mt-7 flex flex-wrap justify-center gap-3">
            <Link href="/login" className={cn(buttonVariants({ variant: "secondary", size: "lg" }), "bg-white text-indigo-700 hover:bg-white/90")}>
              Log in <ArrowRight className="size-4" />
            </Link>
            <Link href="/support" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "border-white/40 bg-transparent text-white hover:bg-white/10 hover:text-white")}>
              Get support
            </Link>
          </div>
        </div>
      </Container>
    </section>
  );
}

/** Body of a legal page: numbered sections */
export function LegalSection({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section id={`s${n}`} className="scroll-mt-24">
      <h2 className="flex items-baseline gap-3 text-lg font-semibold">
        <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-primary/10 text-xs font-semibold text-primary tabular-nums">{n}</span>
        {title}
      </h2>
      <div className="mt-3 grid gap-3 pl-10 text-[15px] leading-relaxed text-muted-foreground [&_li]:ml-4 [&_li]:list-disc [&_strong]:text-foreground">{children}</div>
    </section>
  );
}

export function LegalLayout({ sections, children }: { sections: { n: number; title: string }[]; children: React.ReactNode }) {
  return (
    <Container className="grid gap-10 py-12 lg:grid-cols-[14rem_minmax(0,1fr)]">
      <aside className="hidden lg:block">
        <nav aria-label="On this page" className="sticky top-24 grid gap-1 text-sm">
          <div className="mb-1 text-xs font-semibold tracking-wider text-muted-foreground uppercase">On this page</div>
          {sections.map((s) => (
            <a key={s.n} href={`#s${s.n}`} className="rounded-lg px-2.5 py-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
              {s.n}. {s.title}
            </a>
          ))}
        </nav>
      </aside>
      <div className="grid max-w-3xl gap-9">{children}</div>
    </Container>
  );
}
