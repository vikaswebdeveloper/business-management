import { money } from "@/lib/money";
import { fmtDate } from "@/lib/dates";
import type { BalanceSheet, BsRow, TrialBalance, TbSection } from "@/lib/books-math";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { TableWrap } from "@/components/layout/page";
import { cn } from "@/lib/utils";

const bad = "text-red-600 dark:text-red-400";

export function TrialBalanceTable({ tb }: { tb: TrialBalance }) {
  const sections: { section: TbSection; lines: TrialBalance["lines"] }[] = [];
  for (const l of tb.lines) {
    const last = sections.at(-1);
    if (last && last.section === l.section) last.lines.push(l);
    else sections.push({ section: l.section, lines: [l] });
  }
  return (
    <TableWrap>
      <Table data-trial-balance>
        <TableHeader>
          <TableRow>
            <TableHead>Ledger</TableHead>
            <TableHead className="text-right">Debit</TableHead>
            <TableHead className="text-right">Credit</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {sections.map((s) => (
            <SectionRows key={s.section} title={s.section} lines={s.lines} />
          ))}
          <TableRow className="bg-secondary/60">
            <TableCell className="font-semibold">Total</TableCell>
            <TableCell className="text-right font-semibold tabular-nums" data-total-debit>
              {money(tb.debit)}
            </TableCell>
            <TableCell className="text-right font-semibold tabular-nums" data-total-credit>
              {money(tb.credit)}
            </TableCell>
          </TableRow>
          {tb.difference !== 0 && (
            <TableRow data-difference>
              <TableCell className={cn("font-semibold", bad)}>Difference (the books do not agree: check the entries)</TableCell>
              <TableCell className={cn("text-right font-semibold tabular-nums", bad)}>{tb.difference < 0 ? money(-tb.difference) : ""}</TableCell>
              <TableCell className={cn("text-right font-semibold tabular-nums", bad)}>{tb.difference > 0 ? money(tb.difference) : ""}</TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </TableWrap>
  );
}

function SectionRows({ title, lines }: { title: string; lines: TrialBalance["lines"] }) {
  return (
    <>
      <TableRow className="bg-muted/40">
        <TableCell colSpan={3} className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          {title}
        </TableCell>
      </TableRow>
      {lines.map((l) => (
        <TableRow key={l.key} data-ledger={l.key}>
          <TableCell className="pl-6">{l.name}</TableCell>
          <TableCell className="text-right tabular-nums">{l.amount > 0 ? money(l.amount) : ""}</TableCell>
          <TableCell className="text-right tabular-nums">{l.amount < 0 ? money(-l.amount) : ""}</TableCell>
        </TableRow>
      ))}
    </>
  );
}

function Side({ title, rows, total, testId }: { title: string; rows: BsRow[]; total: number; testId: string }) {
  const groups: { section: string; rows: BsRow[] }[] = [];
  for (const r of rows) {
    const last = groups.at(-1);
    if (last && last.section === r.section) last.rows.push(r);
    else groups.push({ section: r.section, rows: [r] });
  }
  return (
    <TableWrap>
      <Table data-bs-side={testId}>
        <TableHeader>
          <TableRow>
            <TableHead>{title}</TableHead>
            <TableHead className="text-right">Amount</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {groups.map((g) => (
            <GroupRows key={g.section} group={g} />
          ))}
          <TableRow className="bg-secondary/60">
            <TableCell className="font-semibold">Total</TableCell>
            <TableCell className="text-right font-semibold tabular-nums" data-bs-total>
              {money(total)}
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </TableWrap>
  );
}

function GroupRows({ group }: { group: { section: string; rows: BsRow[] } }) {
  const sum = group.rows.reduce((s, r) => s + r.amount, 0);
  return (
    <>
      <TableRow className="bg-muted/40">
        <TableCell className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{group.section}</TableCell>
        <TableCell className="text-right text-xs font-semibold text-muted-foreground tabular-nums">{group.rows.length > 1 ? money(sum) : ""}</TableCell>
      </TableRow>
      {group.rows.map((r) => (
        <TableRow key={r.key} data-bs-row={r.key}>
          <TableCell className="pl-6">{r.name}</TableCell>
          <TableCell className={cn("text-right tabular-nums", r.amount < 0 && bad)}>{money(r.amount)}</TableCell>
        </TableRow>
      ))}
    </>
  );
}

export function BalanceSheetTables({ bs, asOf }: { bs: BalanceSheet; asOf: Date }) {
  return (
    <div className="grid items-start gap-5 xl:grid-cols-2">
      <Side title={`Capital and liabilities as at ${fmtDate(asOf)}`} rows={bs.liabilities} total={bs.totalLiabilities} testId="liabilities" />
      <Side title={`Assets as at ${fmtDate(asOf)}`} rows={bs.assets} total={bs.totalAssets} testId="assets" />
    </div>
  );
}
