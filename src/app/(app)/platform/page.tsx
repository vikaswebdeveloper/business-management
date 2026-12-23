import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { Building2, IndianRupee, MessageSquare, Users } from "lucide-react";
import { rawDb } from "@/lib/db-raw";
import { requirePlatform } from "@/lib/auth";
import { fresh, one } from "@/lib/request";
import { fmtDate } from "@/lib/dates";
import { rupeesText, subscriptionState, planByCode } from "@/lib/plans";
import { PageHeader, Panel, Kpi, KpiGrid, EmptyRow, TableWrap } from "@/components/layout/page";
import { Loading } from "@/components/layout/loading";
import { FilterBar } from "@/components/layout/filter-bar";
import { StateBadge } from "@/components/platform/state-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata: Metadata = { title: "Customers" };

export default function Page({ searchParams }: PageProps<"/platform">) {
  return (
    <Suspense fallback={<Loading />}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

const STATES = [
  { value: "ACTIVE", label: "Active" },
  { value: "GRACE", label: "Ended (grace)" },
  { value: "LOCKED", label: "Locked" },
  { value: "NONE", label: "No plan" },
  { value: "SUSPENDED", label: "Suspended" },
];

async function Content({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await fresh();
  await requirePlatform();
  const sp = await searchParams;
  const q = (one(sp, "q") ?? "").trim().slice(0, 80);
  const stateFilter = one(sp, "state") ?? "";
  const monthStart = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1));

  const [all, orgs, paidAll, paidMonth, openQueries] = await Promise.all([
    rawDb.organization.findMany({ select: { active: true, paidUntil: true } }),
    rawDb.organization.findMany({
      where: q
        ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { users: { some: { role: "ADMIN", OR: [{ email: { contains: q, mode: "insensitive" } }, { name: { contains: q, mode: "insensitive" } }] } } }] }
        : {},
      orderBy: { createdAt: "desc" },
      take: 300,
      include: {
        _count: { select: { businesses: true } },
        users: { where: { role: "ADMIN" }, select: { username: true, name: true, email: true, emailVerifiedAt: true }, orderBy: { id: "asc" }, take: 1 },
      },
    }),
    rawDb.planOrder.aggregate({ where: { status: "PAID" }, _sum: { amountPaise: true } }),
    rawDb.planOrder.aggregate({ where: { status: "PAID", paidAt: { gte: monthStart } }, _sum: { amountPaise: true } }),
    rawDb.enquiry.count({ where: { status: "OPEN" } }),
  ]);

  const stateOf = (o: { active: boolean; paidUntil: Date | null }) => (o.active ? subscriptionState(o.paidUntil) : "SUSPENDED");
  const count = (s: string) => all.filter((o) => stateOf(o) === s).length;
  const rows = orgs.filter((o) => !stateFilter || stateOf(o) === stateFilter);

  return (
    <>
      <PageHeader title="Customers" description="Everyone who signed up. Open a customer to see their plan, businesses and payments, or to change the plan by hand." />
      <KpiGrid className="xl:grid-cols-4">
        <Kpi label="Customers" value={all.length} sub={`${count("ACTIVE")} active, ${count("GRACE") + count("LOCKED")} ended, ${count("NONE")} no plan`} icon={<Users />} accent="blue" />
        <Kpi label="Revenue this month" value={rupeesText(paidMonth._sum.amountPaise ?? 0)} icon={<IndianRupee />} accent="green" />
        <Kpi label="Revenue in total" value={rupeesText(paidAll._sum.amountPaise ?? 0)} icon={<Building2 />} accent="violet" />
        <Kpi label="Open messages" value={openQueries} sub={openQueries ? "Waiting for a reply" : "All answered"} icon={<MessageSquare />} accent="orange" tone={openQueries ? "warn" : undefined} />
      </KpiGrid>
      <FilterBar filters={[{ key: "state", label: "customers", options: STATES }]} searchPlaceholder="Search company, name or email…" />
      <Panel title="All customers" contentClassName="px-0 md:px-2 lg:px-4">
        <TableWrap>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Customer</TableHead>
                <TableHead className="hidden md:table-cell">Administrator</TableHead>
                <TableHead>Plan</TableHead>
                <TableHead className="text-right">Businesses</TableHead>
                <TableHead className="hidden lg:table-cell">Ends</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 && <EmptyRow cols={6} text="No customers match." />}
              {rows.map((o) => {
                const a = o.users[0];
                return (
                  <TableRow key={o.id} data-customer={o.id}>
                    <TableCell>
                      <Link href={`/platform/customers/${o.id}`} className="font-medium text-primary hover:underline">
                        {o.name}
                      </Link>
                      <div className="text-xs text-muted-foreground">Since {fmtDate(o.createdAt)}</div>
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      <div>{a?.name ?? "-"}</div>
                      <div className="text-xs text-muted-foreground">{a?.email ?? a?.username ?? ""}</div>
                    </TableCell>
                    <TableCell>{o.planCode === "CUSTOM" ? "Custom" : (planByCode(o.planCode)?.name ?? "-")}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {o._count.businesses} / {o.businessLimit}
                    </TableCell>
                    <TableCell className="hidden lg:table-cell">{o.paidUntil ? fmtDate(o.paidUntil) : "-"}</TableCell>
                    <TableCell>
                      <StateBadge state={subscriptionState(o.paidUntil)} suspended={!o.active} />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableWrap>
      </Panel>
    </>
  );
}
