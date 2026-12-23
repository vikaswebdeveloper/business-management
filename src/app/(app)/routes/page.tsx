import { Suspense } from "react";
import type { Metadata } from "next";
import { MapPin, Route as RouteIcon, Truck, TrendingUp } from "lucide-react";
import { db } from "@/lib/db";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { requestRange } from "@/lib/request";
import { dateFilter } from "@/lib/filters";
import { getOptions, num } from "@/lib/queries";
import { toISODate } from "@/lib/dates";
import { money } from "@/lib/money";
import { PageHeader, Panel, Kpi, KpiGrid, EmptyRow, TableWrap } from "@/components/layout/page";
import { DateRangeFilter } from "@/components/layout/date-range-filter";
import { Loading } from "@/components/layout/loading";
import { BarList } from "@/components/charts/bar-list";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata: Metadata = { title: "Trips" };

export default function Page({ searchParams }: PageProps<"/routes">) {
  return (
    <Suspense fallback={<Loading />}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

type Route = { name: string; from: string; to: string; out: number; inn: number; outValue: number; inValue: number };

async function Content({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { range, today } = await requestRange(searchParams);
  const user = await requireUser();
  if (!user.business.trips) redirect("/dashboard"); // only for businesses that record trips (Settings, Business)
  const where = { date: dateFilter(range) };
  const [out, inc, places] = await Promise.all([
    db.outgoing.groupBy({ by: ["fromPlace", "toPlace"], where, _count: true, _sum: { amount: true } }),
    db.incoming.groupBy({ by: ["fromPlace", "toPlace"], where, _count: true, _sum: { amount: true, freight: true } }),
    getOptions("PLACE", { includeInactive: true }),
  ]);

  const routes = new Map<string, Route>();
  const get = (from: string | null, to: string | null) => {
    const f = from || "?";
    const t = to || "?";
    const key = `${f} → ${t}`;
    let r = routes.get(key);
    if (!r) routes.set(key, (r = { name: key, from: f, to: t, out: 0, inn: 0, outValue: 0, inValue: 0 }));
    return r;
  };
  for (const g of out) {
    if (!g.fromPlace && !g.toPlace) continue;
    const r = get(g.fromPlace, g.toPlace);
    r.out += g._count;
    r.outValue += num(g._sum.amount);
  }
  for (const g of inc) {
    if (!g.fromPlace && !g.toPlace) continue;
    const r = get(g.fromPlace, g.toPlace);
    r.inn += g._count;
    r.inValue += num(g._sum.amount) + num(g._sum.freight);
  }
  const list = [...routes.values()].sort((a, b) => b.out + b.inn - (a.out + a.inn));
  const trips = list.reduce((s, r) => s + r.out + r.inn, 0);

  const placeStats = places
    .filter((p) => p.active)
    .map((p) => ({
      name: p.name,
      starts: list.filter((r) => r.from === p.name).reduce((s, r) => s + r.out + r.inn, 0),
      ends: list.filter((r) => r.to === p.name).reduce((s, r) => s + r.out + r.inn, 0),
    }));

  return (
    <>
      <PageHeader title="Trips" description="Where your goods travel. Built from the vehicle, driver and from / to places recorded on purchases and sales. Turn trips on or off in Settings, Business.">
        <DateRangeFilter from={toISODate(range.from)} to={toISODate(range.to)} today={toISODate(today)} />
      </PageHeader>
      <KpiGrid>
        <Kpi label="Places" value={places.filter((p) => p.active).length} sub="Edit them in Settings, Lists" icon={<MapPin />} accent="violet" />
        <Kpi label="Routes used" value={list.length} icon={<RouteIcon />} accent="blue" />
        <Kpi label="Trips" value={trips} sub="Purchases + sales" icon={<Truck />} accent="amber" />
        <Kpi label="Busiest route" value={list[0]?.name ?? "-"} sub={list[0] ? `${list[0].out + list[0].inn} trips` : undefined} icon={<TrendingUp />} accent="green" />
      </KpiGrid>
      <div className="mb-5 grid items-start gap-5 lg:grid-cols-3">
        <Panel title="Busiest routes" description="By number of trips">
          <BarList items={list.slice(0, 7).map((r) => ({ name: r.name, value: r.out + r.inn, color: "var(--series-1)" }))} empty="No trips with a route yet." />
        </Panel>
        <Panel title="Places" description="Trips that start or end at each place" className="lg:col-span-2">
          <ul className="grid gap-2 sm:grid-cols-2">
            {placeStats.map((p) => (
              <li key={p.name} className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-sm">
                <span className="flex min-w-0 items-center gap-2">
                  <MapPin className="size-4 shrink-0 text-primary" />
                  <span className="truncate font-medium">{p.name}</span>
                </span>
                <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                  {p.starts} out · {p.ends} in
                </span>
              </li>
            ))}
            {placeStats.length === 0 && <li className="text-sm text-muted-foreground">No places yet. Add them in Settings, Lists.</li>}
          </ul>
        </Panel>
      </div>
      <Panel title="All routes" contentClassName="px-0 md:px-2 lg:px-4">
        <TableWrap>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Route</TableHead>
                <TableHead className="text-right">Sales</TableHead>
                <TableHead className="text-right">Purchases</TableHead>
                <TableHead className="hidden text-right md:table-cell">Delivered value</TableHead>
                <TableHead className="hidden text-right md:table-cell">Purchased value</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.length === 0 && <EmptyRow cols={5} text="No routes in this period." />}
              {list.map((r) => (
                <TableRow key={r.name}>
                  <TableCell className="font-medium">{r.name}</TableCell>
                  <TableCell className="text-right tabular-nums">{r.out}</TableCell>
                  <TableCell className="text-right tabular-nums">{r.inn}</TableCell>
                  <TableCell className="hidden text-right tabular-nums md:table-cell">{money(r.outValue)}</TableCell>
                  <TableCell className="hidden text-right tabular-nums md:table-cell">{money(r.inValue)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableWrap>
      </Panel>
    </>
  );
}
