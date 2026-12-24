import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ArrowLeft, Landmark, ReceiptIndianRupee, Scale, Wallet } from "lucide-react";
import { requireOwner } from "@/lib/auth";
import { fresh } from "@/lib/request";
import { fmtDate, todayDate } from "@/lib/dates";
import { paginate } from "@/lib/paginate";
import { getBusiness, getStatement } from "@/lib/queries";
import { getStatementGoods } from "@/lib/statement-goods";
import { shortParticulars } from "@/lib/statement-particulars";
import { reminderText } from "@/lib/whatsapp";
import { db } from "@/lib/db";
import { ageBills } from "@/lib/report-math";
import { SHARE_LINKS_KEY, saleShareText, shareLinksOn } from "@/lib/share-link-server";
import { ShareInvoiceIcon } from "@/components/share/share-invoice";
import { money } from "@/lib/money";
import { PageHeader, Panel, Kpi, KpiGrid, EmptyRow, TableWrap } from "@/components/layout/page";
import { Pagination } from "@/components/layout/pagination";
import { Loading } from "@/components/layout/loading";
import { ExcelLink, PrintButton } from "@/components/layout/export-actions";
import { WhatsAppButton } from "@/components/layout/whatsapp-button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Statement" };

export default function Page({ params, searchParams }: PageProps<"/ledger/[id]">) {
  return (
    <Suspense fallback={<Loading />}>
      <Content params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Content({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await fresh();
  const { id } = await params;
  const sp = await searchParams;
  const user = await requireOwner();
  const partyId = Number.parseInt(id, 10);
  if (!Number.isFinite(partyId)) notFound();
  const [st, business, clientGoods, supplierGoods, sales, linkSetting] = await Promise.all([
    getStatement(partyId),
    getBusiness(),
    // the party's type is not known yet: fetch the goods of both sides at once rather than one after the other
    getStatementGoods(partyId, true),
    getStatementGoods(partyId, false),
    // invoice numbers of the client's sales, for sharing a bill on WhatsApp
    db.outgoing.findMany({ where: { partyId }, select: { id: true, invoiceNo: true, challanNo: true, date: true, amount: true, tcs: true } }),
    db.setting.findFirst({ where: { key: SHARE_LINKS_KEY } }),
  ]);
  if (!st) notFound();
  const { party, isClient } = st;
  const goods = isClient ? clientGoods : supplierGoods;
  const newestFirst = [...st.entries].reverse();
  const { rows, info } = paginate(newestFirst, sp);
  const showOpening = info.page === info.pages;
  // the oldest bill not yet paid, paying off the oldest bills first
  const oldest = ageBills(
    [...(st.opening > 0 ? [{ date: party.createdAt, amount: st.opening }] : []), ...st.entries.map((e) => ({ date: e.date, amount: e.debit - e.credit }))],
    st.opening < 0 ? -st.opening : 0,
    party.creditDays,
    todayDate(),
  ).oldestUnpaid;
  const wa = reminderText(business.whatsappTemplate, {
    name: party.name,
    amount: money(st.balance),
    business: business.businessName,
    date: fmtDate(todayDate()),
    oldest: oldest ? fmtDate(oldest) : null,
  });
  const saleById = new Map(sales.map((o) => [o.id, o]));
  const share = { id: user.business!.id, name: business.businessName, linksOn: shareLinksOn(linkSetting?.value) };
  const shareFor = (key: string) => {
    const sale = isClient && key.startsWith("b") ? saleById.get(Number(key.slice(1))) : undefined;
    return sale ? <ShareInvoiceIcon phone={party.phone} text={saleShareText({ ...sale, party }, share)} /> : null;
  };

  const kindBadge = (k: string) =>
    k === "BILL" ? (
      <Badge variant="outline">Bill</Badge>
    ) : k === "PAYMENT" ? (
      <Badge variant="secondary">Payment</Badge>
    ) : k === "RETURN" ? (
      <Badge className="border-violet-500/25 bg-violet-500/12 text-violet-700 dark:text-violet-300">Return</Badge>
    ) : (
      <Badge variant="destructive">Bounced</Badge>
    );

  return (
    <>
      <Link href={isClient ? "/ledger" : "/ledger?type=supplier"} className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-primary">
        <ArrowLeft className="size-4" /> Back to ledger
      </Link>
      <PageHeader
        title={party.name}
        description={[isClient ? "Client" : "Supplier", party.phone, party.city, party.state].filter(Boolean).join(" · ")}
      >
        {isClient && st.balance > 0.5 && <WhatsAppButton phone={party.phone} text={wa} />}
        <PrintButton href={`/print/statement/${party.id}`} />
        <ExcelLink kind="statement" extra={{ id: String(party.id) }} />
      </PageHeader>
      <KpiGrid>
        <Kpi label="Opening balance" value={money(st.opening)} icon={<Landmark />} accent="indigo" />
        <Kpi label={isClient ? "Billed" : "Purchased"} value={money(st.billed)} icon={<ReceiptIndianRupee />} accent="blue" />
        <Kpi label={isClient ? "Received" : "Paid"} value={money(st.paid)} sub={st.returns ? `Returns ${money(st.returns)}` : undefined} icon={<Wallet />} accent={isClient ? "sky" : "indigo"} />
        <Kpi label={isClient ? "Balance due" : "Balance payable"} value={money(st.balance)} icon={<Scale />} accent={st.balance < -0.5 ? "green" : "amber"} />
      </KpiGrid>
      <Panel contentClassName="px-0 md:px-2 lg:px-4">
        <TableWrap>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Particulars (HSN)</TableHead>
                <TableHead className="text-right">Debit</TableHead>
                <TableHead className="text-right">Credit</TableHead>
                <TableHead className="text-right">Balance</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 && !showOpening && <EmptyRow cols={6} text="No entries." />}
              {rows.map((e) => (
                <TableRow key={e.key}>
                  <TableCell className="tabular-nums">{fmtDate(e.date)}</TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1">
                      {kindBadge(e.kind)}
                      {shareFor(e.key)}
                    </div>
                  </TableCell>
                  <TableCell
                    className={cn("max-w-md whitespace-normal", e.kind === "BOUNCED" && "text-muted-foreground line-through")}
                    title={[e.ref, e.details].filter(Boolean).join(" - ")}
                    data-particulars
                  >
                    {shortParticulars(e, goods)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{e.debit ? money(e.debit) : ""}</TableCell>
                  <TableCell className="text-right tabular-nums">{e.credit ? money(e.credit) : ""}</TableCell>
                  <TableCell className="text-right font-medium tabular-nums">{money(e.balance)}</TableCell>
                </TableRow>
              ))}
              {showOpening && (
                <TableRow>
                  <TableCell className="text-muted-foreground">Start</TableCell>
                  <TableCell>
                    <Badge variant="outline">Opening</Badge>
                  </TableCell>
                  <TableCell className="text-muted-foreground">Opening balance</TableCell>
                  <TableCell />
                  <TableCell />
                  <TableCell className="text-right font-medium tabular-nums">{money(st.opening)}</TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </TableWrap>
        <Pagination info={info} path={`/ledger/${party.id}`} sp={sp} />
      </Panel>
    </>
  );
}
