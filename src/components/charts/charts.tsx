"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { moneyCompact, money } from "@/lib/money";
import { CRITICAL, SERIES, WARNING } from "@/lib/chart-colors";

type Row = Record<string, string | number | null | undefined>;

const axisTick = { fill: "var(--muted-foreground)", fontSize: 12 };

type TipProps = {
  active?: boolean;
  payload?: { name?: string; value?: number; color?: string; fill?: string; stroke?: string; dataKey?: string; payload?: Row }[];
  label?: string | number;
  total?: boolean;
  format?: (n: number) => string;
};

function TooltipBox({ active, payload, label, total, format = money }: TipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const sum = payload.reduce((s, p) => s + (Number(p.value) || 0), 0);
  return (
    <div className="rounded-lg border bg-popover px-3 py-2 text-xs shadow-md">
      {label !== undefined && <div className="mb-1 font-medium">{label}</div>}
      {payload.map((p, i) => (
        <div key={i} className="flex items-center gap-2">
          <span className="size-2 rounded-[2px]" style={{ background: p.color ?? p.fill ?? p.stroke }} />
          <span className="text-muted-foreground">{p.name}</span>
          <span className="ml-auto pl-4 font-medium tabular-nums">{format(Number(p.value) || 0)}</span>
        </div>
      ))}
      {total && payload.length > 1 && (
        <div className="mt-1 flex items-center gap-2 border-t pt-1">
          <span className="text-muted-foreground">Total</span>
          <span className="ml-auto pl-4 font-semibold tabular-nums">{format(sum)}</span>
        </div>
      )}
    </div>
  );
}

const legendFormatter = (value: string) => (
  <span style={{ color: "var(--muted-foreground)", fontSize: 12 }}>{value}</span>
);

export type SeriesDef = { key: string; name?: string; color?: string };

export function LineTrend({
  data,
  xKey = "month",
  series,
  height = 280,
}: {
  data: Row[];
  xKey?: string;
  series: SeriesDef[];
  height?: number;
}) {
  return (
    <div style={{ height }} data-chart="line">
      <ResponsiveContainer width="100%" height="100%" debounce={320}>
        <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey={xKey} tick={axisTick} tickLine={false} axisLine={false} />
          <YAxis tick={axisTick} tickLine={false} axisLine={false} tickFormatter={moneyCompact} width={56} />
          <Tooltip content={<TooltipBox />} cursor={{ stroke: "var(--muted-foreground)", strokeDasharray: "4 4" }} />
          {series.length > 1 && <Legend iconType="circle" iconSize={8} formatter={legendFormatter} itemSorter={null} />}
          {series.map((s, i) => {
            const c = s.color ?? SERIES[i % SERIES.length];
            return (
              <Line
                key={s.key}
                type="monotone"
                dataKey={s.key}
                name={s.name ?? s.key}
                stroke={c}
                strokeWidth={2}
                dot={{ r: 3, fill: "var(--card)", stroke: c, strokeWidth: 2 }}
                activeDot={{ r: 5, fill: c, stroke: "var(--card)", strokeWidth: 2 }}
                isAnimationActive={false}
              />
            );
          })}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function BarTrend({
  data,
  xKey = "month",
  series,
  stacked,
  horizontal,
  height = 280,
  colorField,
  format,
}: {
  data: Row[];
  xKey?: string;
  series: SeriesDef[];
  stacked?: boolean;
  horizontal?: boolean;
  height?: number;
  /** row field holding a CSS color for each bar (single series) */
  colorField?: string;
  format?: (n: number) => string;
}) {
  const fmt = format ?? money;
  return (
    <div style={{ height }} data-chart="bar">
      <ResponsiveContainer width="100%" height="100%" debounce={320}>
        <BarChart
          data={data}
          layout={horizontal ? "vertical" : "horizontal"}
          margin={{ top: 8, right: 12, bottom: 0, left: 0 }}
          barCategoryGap="24%"
          barGap={2}
        >
          <CartesianGrid vertical={!!horizontal} horizontal={!horizontal} stroke="var(--border)" />
          {horizontal ? (
            <>
              <XAxis type="number" tick={axisTick} tickLine={false} axisLine={false} tickFormatter={moneyCompact} />
              <YAxis type="category" dataKey={xKey} tick={axisTick} tickLine={false} axisLine={false} width={110} />
            </>
          ) : (
            <>
              <XAxis dataKey={xKey} tick={axisTick} tickLine={false} axisLine={false} />
              <YAxis tick={axisTick} tickLine={false} axisLine={false} tickFormatter={moneyCompact} width={56} />
            </>
          )}
          <Tooltip
            content={<TooltipBox total={stacked} format={fmt} />}
            cursor={{ fill: "var(--muted)", fillOpacity: 0.6 }}
          />
          {series.length > 1 && <Legend iconType="circle" iconSize={8} formatter={legendFormatter} itemSorter={null} />}
          {series.map((s, i) => {
            const c = s.color ?? SERIES[i % SERIES.length];
            const last = i === series.length - 1;
            const radius: [number, number, number, number] = stacked
              ? last
                ? horizontal
                  ? [0, 4, 4, 0]
                  : [4, 4, 0, 0]
                : [0, 0, 0, 0]
              : horizontal
                ? [0, 4, 4, 0]
                : [4, 4, 0, 0];
            return (
              <Bar
                key={s.key}
                dataKey={s.key}
                name={s.name ?? s.key}
                fill={c}
                stackId={stacked ? "a" : undefined}
                stroke={stacked ? "var(--card)" : undefined}
                strokeWidth={stacked ? 1 : 0}
                radius={radius}
                maxBarSize={36}
                isAnimationActive={false}
              >
                {colorField &&
                  data.map((row, j) => <Cell key={j} fill={(row[colorField] as string | undefined) ?? c} />)}
              </Bar>
            );
          })}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export type DonutSlice = { name: string; value: number; color?: string };

export function Donut({ data, centerLabel = "Total", height = 200 }: { data: DonutSlice[]; centerLabel?: string; height?: number }) {
  const total = data.reduce((s, d) => s + d.value, 0);
  if (!total) return <p className="py-10 text-center text-sm text-muted-foreground">No data in this period.</p>;
  return (
    <div data-chart="donut">
      <div className="relative" style={{ height }}>
        <ResponsiveContainer width="100%" height="100%" debounce={320}>
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              nameKey="name"
              innerRadius="62%"
              outerRadius="92%"
              paddingAngle={1}
              stroke="var(--card)"
              strokeWidth={2}
              isAnimationActive={false}
            >
              {data.map((d, i) => (
                <Cell key={d.name} fill={d.color ?? SERIES[i % SERIES.length]} />
              ))}
            </Pie>
            <Tooltip content={<TooltipBox />} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
          <div>
            <div className="text-xs text-muted-foreground">{centerLabel}</div>
            <div className="text-lg font-semibold tabular-nums">{moneyCompact(total)}</div>
          </div>
        </div>
      </div>
      <ul className="mt-3 grid gap-1.5 text-sm">
        {data.map((d, i) => (
          <li key={d.name} className="flex items-center gap-2">
            <span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: d.color ?? SERIES[i % SERIES.length] }} />
            <span className="min-w-0 flex-1 truncate">{d.name}</span>
            <span className="tabular-nums">{money(d.value)}</span>
            <span className="w-12 text-right text-xs text-muted-foreground tabular-nums">
              {((d.value / total) * 100).toFixed(0)}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export { CRITICAL, WARNING };
