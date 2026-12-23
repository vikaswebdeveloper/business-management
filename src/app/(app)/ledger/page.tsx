import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { Hourglass, Landmark, ReceiptIndianRupee, Wallet, PiggyBank } from "lucide-react";
import { requireOwner } from "@/lib/auth";
import { fresh } from "@/lib/request";
import { todayDate, fmtDate } from "@/lib/dates";
import { ledgerFilters } from "@/lib/filters";
import { paginate } from "@/lib/paginate";
import { getBusiness, getOptions, getPartyBalances } from "@/lib/queries";
import { saveParty } from "@/app/actions";
import { EntryDialog } from "@/components/forms/entry-dialog";
import { PartyFields } from "@/components/forms/entity-fields";
import { fillTemplate } from "@/lib/whatsapp";
import { money } from "@/lib/money";
import { buildHref } from "@/lib/url";
import { PageHeader, Panel, Kpi, KpiGrid, EmptyRow, TableWrap } from "@/components/layout/page";
import { SectionTabs } from "@/components/layout/section-tabs";
import { FilterBar } from "@/components/layout/filter-bar";
import { locationFilter, partyIdsAt } from "@/lib/location";
import { Pagination } from "@/components/layout/pagination";
import { Loading } from "@/components/layout/loading";
import { Segmented } from "@/components/layout/segmented";
import { BarList } from "@/components/charts/bar-list";
import { WhatsAppIcon } from "@/components/layout/whatsapp-button";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Clients & suppliers" };

export default function Page({ searchParams }: PageProps<"/ledger">) {
  return (
    <Suspense fallback={<Loading />}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

async function Content({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await fresh();
  const sp = await searchParams;
  await requireOwner();
  const f = ledgerFilters(sp);
  const isClient = f.type === "CLIENT";
  const [all, business, states, locF, atLoc] = await Promise.all([
    getPartyBalances(f.type),
    getBusiness(),
    getOptions("STATE"),
    locationFilter(f.type),
    partyIdsAt(f.loc),
  ]);
  const today = todayDate();

  let rows = all.filter((r) => r.active || Math.abs(r.balance) > 0.5);
  if (atLoc) rows = rows.filter((r) => atLoc.has(r.id));
  if (f.q) rows = rows.filter((r) => [r.name, r.phone, r.city].some((v) => v?.toLowerCase().includes(f.q!)));
  if (f.balance === "due") rows = rows.filter((r) => r.balance > 0.5);
  else if (f.balance === "advance") rows = rows.filter((r) => r.balance < -0.5);
  else if (f.balance === "settled") rows = rows.filter((r) => Math.abs(r.balance) <= 0.5);

  const sum = (k: "billed" | "paid" | "returns" | "opening" | "balance") => rows.reduce((s, r) => s + r[k], 0);
  const pending = rows.filter((r) => r.balance > 0.5).reduce((s, r) => s + r.balance, 0);
  const advance = rows.filter((r) => r.balance < -0.5).reduce((s, r) => s - r.balance, 0);
  const top = [...rows].filter((r) => r.balance > 0.5).sort((a, b) => b.balance - a.balance).slice(0, 8);
  const { rows: pageRows, info } = paginate(rows, sp);
  const path = "/ledger";

  return (
    <>
      <SectionTabs section="ledger" active="/ledger" />
      <PageHeader
        title="Clients & suppliers"
        description={isClient ? "Everyone you sell to and what they owe you (khata). Open a name for the full statement." : "Everyone you buy from and what you owe them (khata). Open a name for the full statement."}
      >
        <EntryDialog title={isClient ? "New client" : "New supplier"} triggerLabel={isClient ? "New client" : "New supplier"} action={saveParty}>
          <PartyFields type={f.type} states={states.filter((s) => s.active)} />
        </EntryDialog>
        <Segmented
          items={[
            { href: buildHref(path, sp, { type: null }, ["page", "balance"]), label: "Clients", active: isClient },
            { href: buildHref(path, sp, { type: "supplier" }, ["page", "balance"]), label: "Suppliers", active: !isClient },
          ]}
        />
        <Link href={buildHref("/ageing", {}, { type: isClient ? null : "supplier" })} className={cn(buttonVariants({ variant: "outline" }))}>
          <Hourglass className="size-4 text-primary" />
          Ageing
        </Link>
      </PageHeader>
      <FilterBar
        excelKind="ledger"
        searchPlaceholder="Search name, phone, city…"
        filters={[
          {
            key: "balance",
            label: "balances",
            options: [
              { value: "due", label: isClient ? "Has dues" : "We owe" },
              { value: "advance", label: "Advance" },
              { value: "settled", label: "Settled" },
            ],
          },
          locF,
        ]}
      />
      <p className="-mt-2 mb-3 text-xs text-muted-foreground">All-time totals from the first entry, after returns. Not affected by dates.</p>
      <KpiGrid>
        <Kpi label={isClient ? "Total billed" : "Total purchased"} value={money(sum("billed"))} icon={<ReceiptIndianRupee />} accent="blue" />
        <Kpi label={isClient ? "Total received" : "Total paid"} value={money(sum("paid"))} icon={<Wallet />} accent={isClient ? "sky" : "indigo"} />
        <Kpi label={isClient ? "Pending from clients" : "Payable to suppliers"} value={money(pending)} icon={<Landmark />} accent="amber" />
        <Kpi label="Advance balance" value={money(advance)} icon={<PiggyBank />} accent="green" />
      </KpiGrid>
      <div className="grid gap-5">
        <Panel title={isClient ? "Top pending balances" : "Top payables"}>
          <BarList items={top.map((r) => ({ name: r.name, value: r.balance, href: `/ledger/${r.id}`, color: "var(--series-4)" }))} empty="Nothing pending." />
        </Panel>
        <div>
          <Panel contentClassName="px-0 md:px-2 lg:px-4">
            <TableWrap>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead className="hidden xl:table-cell">Phone</TableHead>
                    <TableHead className="text-right">Opening</TableHead>
                    <TableHead className="text-right">{isClient ? "Billed" : "Purchased"}</TableHead>
                    <TableHead className="text-right">{isClient ? "Received" : "Paid"}</TableHead>
                    <TableHead className="hidden text-right xl:table-cell">Returns</TableHead>
                    <TableHead className="text-right">Balance</TableHead>
                    <TableHead className="w-10" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pageRows.length === 0 && <EmptyRow cols={8} text="No parties match." />}
                  {pageRows.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell>
                        <Link href={`/ledger/${r.id}`} className="font-medium hover:text-primary hover:underline">
                          {r.name}
                        </Link>
                        <div className="text-xs text-muted-foreground">{[r.city, r.state].filter(Boolean).join(", ")}</div>
                      </TableCell>
                      <TableCell className="hidden text-muted-foreground xl:table-cell">{r.phone}</TableCell>
                      <TableCell className="text-right tabular-nums">{money(r.opening)}</TableCell>
                      <TableCell className="text-right tabular-nums">{money(r.billed)}</TableCell>
                      <TableCell className="text-right tabular-nums">{money(r.paid)}</TableCell>
                      <TableCell className="hidden text-right tabular-nums xl:table-cell">{money(r.returns)}</TableCell>
                      <TableCell
                        className={cn(
                          "text-right font-semibold tabular-nums",
                          r.balance < -0.5 && "text-emerald-600 dark:text-emerald-400",
                        )}
                      >
                        {r.balance < -0.5 ? `${money(-r.balance)} advance` : money(r.balance)}
                      </TableCell>
                      <TableCell>
                        {isClient && r.balance > 0.5 && (
                          <WhatsAppIcon
                            phone={r.phone}
                            text={fillTemplate(business.whatsappTemplate, {
                              name: r.name,
                              amount: money(r.balance),
                              business: business.businessName,
                              date: fmtDate(today),
                            })}
                          />
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
                {rows.length > 0 && (
                  <TableFooter>
                    <TableRow>
                      <TableCell className="font-semibold">Total</TableCell>
                      <TableCell className="hidden xl:table-cell" />
                      <TableCell className="text-right tabular-nums">{money(sum("opening"))}</TableCell>
                      <TableCell className="text-right tabular-nums">{money(sum("billed"))}</TableCell>
                      <TableCell className="text-right tabular-nums">{money(sum("paid"))}</TableCell>
                      <TableCell className="hidden text-right tabular-nums xl:table-cell">{money(sum("returns"))}</TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">{money(sum("balance"))}</TableCell>
                      <TableCell />
                    </TableRow>
                  </TableFooter>
                )}
              </Table>
            </TableWrap>
            <Pagination info={info} path={path} sp={sp} />
          </Panel>
        </div>
      </div>
    </>
  );
}
