import type { Metadata } from "next";
import { Sparkles } from "lucide-react";
import { Container, PageHero } from "@/components/site/blocks";
import { CHANGELOG, type ChangeKind } from "@/lib/changelog";
import { SITE } from "@/lib/site";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "What's new",
  description: `The latest changes to ${SITE.name}.`,
};

const KIND: Record<ChangeKind, string> = {
  New: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400",
  Improved: "bg-blue-500/12 text-blue-700 dark:text-blue-400",
  Security: "bg-violet-500/12 text-violet-700 dark:text-violet-400",
};

export default function WhatsNewPage() {
  return (
    <>
      <PageHero
        eyebrow="What's new"
        title="Updates and improvements"
        description="A dated list of what has changed, newest first."
        icon={<Sparkles />}
        chips={[`Latest: version ${CHANGELOG[0].version}`]}
      />
      <section className="pb-16 sm:pb-24">
        <Container className="max-w-3xl">
          <ol className="relative grid gap-8 border-l pl-6 sm:pl-8">
            {CHANGELOG.map((r, i) => (
              <li key={r.version} className="relative">
                <span
                  aria-hidden
                  className={cn(
                    "absolute top-1.5 -left-[1.95rem] size-3.5 rounded-full border-2 border-background sm:-left-[2.45rem]",
                    i === 0 ? "bg-primary ring-4 ring-primary/20" : "bg-muted-foreground/40",
                  )}
                />
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary tabular-nums">Version {r.version}</span>
                  <time className="text-sm text-muted-foreground">{r.date}</time>
                  {i === 0 && <span className="rounded-full bg-emerald-500/12 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">Latest</span>}
                </div>
                <h2 className="mt-2 text-xl font-semibold tracking-tight">{r.title}</h2>
                <ul className="mt-3 grid gap-2.5 rounded-2xl border bg-card p-4 shadow-xs sm:p-5">
                  {r.changes.map((c) => (
                    <li key={c.text} className="flex items-start gap-3 text-[15px] leading-relaxed">
                      <span className={cn("mt-0.5 shrink-0 rounded-md px-2 py-0.5 text-xs font-medium", KIND[c.kind])}>{c.kind}</span>
                      <span className="text-muted-foreground">{c.text}</span>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        </Container>
      </section>
    </>
  );
}
