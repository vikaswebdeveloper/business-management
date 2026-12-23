import { Suspense } from "react";
import type { Metadata } from "next";
import { CircleAlert, Mail, MailCheck } from "lucide-react";
import { rawDb } from "@/lib/db-raw";
import { requirePlatform } from "@/lib/auth";
import { fresh } from "@/lib/request";
import { addDays, fmtDateTime, todayDate } from "@/lib/dates";
import { EMAIL_KIND, EMAIL_STATUS } from "@/lib/email-kinds";
import { PageHeader, Panel, Kpi, KpiGrid, EmptyRow, TableWrap } from "@/components/layout/page";
import { Loading } from "@/components/layout/loading";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata: Metadata = { title: "Emails" };

export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  await fresh();
  await requirePlatform();
  const since = addDays(todayDate(), -30);
  const [rows, sent, failed, notSent] = await Promise.all([
    rawDb.emailLog.findMany({ orderBy: { id: "desc" }, take: 200 }),
    rawDb.emailLog.count({ where: { status: "SENT", createdAt: { gte: since } } }),
    rawDb.emailLog.count({ where: { status: "FAILED", createdAt: { gte: since } } }),
    rawDb.emailLog.count({ where: { status: "NOT_SENT", createdAt: { gte: since } } }),
  ]);
  return (
    <>
      <PageHeader
        title="Emails"
        description="Every email the service sends: sign-up confirmations, password resets and similar. Only the address, the kind and the result are kept, never the message, because it can hold one-time links. The newest 200 are shown."
      />
      <KpiGrid className="xl:grid-cols-3">
        <Kpi label="Sent, last 30 days" value={sent} icon={<MailCheck />} accent="green" />
        <Kpi label="Failed, last 30 days" value={failed} icon={<CircleAlert />} accent="orange" tone={failed > 0 ? "warn" : undefined} />
        <Kpi label="Not sent, last 30 days" value={notSent} sub="No email service set up" icon={<Mail />} accent="amber" />
      </KpiGrid>
      <Panel title="Email log" contentClassName="px-0 md:px-2 lg:px-4">
        <TableWrap>
          <Table data-email-log>
            <TableHeader>
              <TableRow>
                <TableHead>When</TableHead>
                <TableHead>To</TableHead>
                <TableHead>Kind</TableHead>
                <TableHead className="text-right">Result</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 && <EmptyRow cols={4} text="No emails yet." />}
              {rows.map((m) => (
                <TableRow key={m.id}>
                  <TableCell className="whitespace-nowrap">{fmtDateTime(m.createdAt)}</TableCell>
                  <TableCell className="break-all">{m.toAddress}</TableCell>
                  <TableCell>{EMAIL_KIND[m.kind] ?? m.kind}</TableCell>
                  <TableCell className="text-right">
                    <Badge variant={m.status === "SENT" ? "outline" : m.status === "FAILED" ? "destructive" : "secondary"}>{EMAIL_STATUS[m.status] ?? m.status}</Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableWrap>
      </Panel>
    </>
  );
}
