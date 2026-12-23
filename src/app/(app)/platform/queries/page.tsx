import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { rawDb } from "@/lib/db-raw";
import { requirePlatform } from "@/lib/auth";
import { fresh, one } from "@/lib/request";
import { fmtDateTime } from "@/lib/dates";
import { TOPIC_LABEL } from "@/lib/enquiry";
import { saveEnquiryNote, setEnquiryStatus } from "@/app/platform-actions";
import { PageHeader } from "@/components/layout/page";
import { Loading } from "@/components/layout/loading";
import { TextAreaField } from "@/components/forms/fields";
import { ActionButton, ActionForm } from "@/components/platform/controls";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { SITE } from "@/lib/site";

export const metadata: Metadata = { title: "Messages" };

export default function Page({ searchParams }: PageProps<"/platform/queries">) {
  return (
    <Suspense fallback={<Loading />}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

async function Content({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await fresh();
  await requirePlatform();
  const sp = await searchParams;
  const show = one(sp, "show") === "done" ? "DONE" : "OPEN";
  const [rows, open, done] = await Promise.all([
    rawDb.enquiry.findMany({ where: { status: show }, orderBy: { createdAt: show === "OPEN" ? "asc" : "desc" }, take: 100 }),
    rawDb.enquiry.count({ where: { status: "OPEN" } }),
    rawDb.enquiry.count({ where: { status: "DONE" } }),
  ]);
  const tab = (active: boolean) => cn(buttonVariants({ variant: active ? "default" : "outline", size: "sm" }));
  return (
    <>
      <PageHeader title="Messages" description="Questions and requests sent from the Support page. Reply by email, then mark them done.">
        <Link href="/platform/queries" className={tab(show === "OPEN")}>Open ({open})</Link>
        <Link href="/platform/queries?show=done" className={tab(show === "DONE")}>Done ({done})</Link>
      </PageHeader>
      {rows.length === 0 && <div className="rounded-xl border border-dashed bg-card/60 py-12 text-center text-sm text-muted-foreground">{show === "OPEN" ? "No open messages. All answered." : "Nothing marked done yet."}</div>}
      <div className="grid gap-3" data-queries>
        {rows.map((q) => (
          <section key={q.id} data-query={q.id} className="rounded-xl border bg-card p-4">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-medium">{q.name}</h2>
              <Badge variant="secondary">{TOPIC_LABEL[q.topic] ?? q.topic}</Badge>
              <span className="ml-auto text-xs text-muted-foreground">{fmtDateTime(q.createdAt)}</span>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              {q.email}
              {q.phone ? ` · ${q.phone}` : ""}
            </p>
            <p className="mt-3 text-sm whitespace-pre-wrap">{q.message}</p>
            <div className="mt-4 grid gap-3 border-t pt-3 md:grid-cols-[1fr_auto]">
              <ActionForm action={saveEnquiryNote} submitLabel="Save note" variant="outline">
                <input type="hidden" name="id" value={q.id} />
                <TextAreaField name="note" label="Private note" rows={2} defaultValue={q.note} />
              </ActionForm>
              <div className="flex flex-wrap content-start items-start gap-2">
                <a
                  className={buttonVariants({ size: "sm" })}
                  href={`mailto:${q.email}?subject=${encodeURIComponent(`Re: ${SITE.name}`)}`}
                >
                  Reply by email
                </a>
                <ActionButton action={setEnquiryStatus} args={[q.id, show === "OPEN" ? "DONE" : "OPEN"]} label={show === "OPEN" ? "Mark done" : "Reopen"} />
              </div>
            </div>
          </section>
        ))}
      </div>
    </>
  );
}
