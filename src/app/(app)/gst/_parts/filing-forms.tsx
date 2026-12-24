"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Printer, Undo2 } from "lucide-react";
import { markFiled, reclaimItc, reverseItc, saveRule42, unmarkFiled } from "@/app/gst-filing-actions";
import { FancySelect } from "@/components/forms/fancy-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RETURN_TYPES, daysLate, dueDateOf, lateFee, lateInterest, periodChoices, type ReturnType } from "@/lib/gst-filing";
import { rule42, rule43 } from "@/lib/gst-itc";
import type { Tax } from "@/lib/gst-math";
import { money2 } from "@/lib/money";

function Err({ text }: { text: string }) {
  return text ? (
    <p role="alert" className="text-sm text-destructive">
      {text}
    </p>
  ) : null;
}

const iso = (d: Date) => d.toISOString().slice(0, 10);
const dmy = (d: Date) => iso(d).split("-").reverse().join("-");

/** Marks a return as filed: return, period, date, ARN and what was paid. */
export function MarkFiledForm({ years, fy, today, types }: { years: string[]; fy: string; today: string; types: ReturnType[] }) {
  const router = useRouter();
  const [type, setType] = useState<ReturnType>(types[0]);
  const [year, setYear] = useState(fy);
  const choices = useMemo(() => periodChoices(type, year), [type, year]);
  const [period, setPeriod] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [pending, start] = useTransition();
  const current = choices.some((c) => c.value === period) ? period : (choices[0]?.value ?? "");
  const due = current ? dueDateOf(type, current) : null;
  return (
    <form
      className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
      data-mark-filed
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        setError("");
        setDone("");
        start(async () => {
          const res = await markFiled(fd);
          if (res.ok) {
            setDone("Saved");
            router.refresh();
          } else setError(res.error ?? "Could not save");
        });
      }}
    >
      <div className="grid gap-1.5">
        <Label>Return</Label>
        <FancySelect name="returnType" ariaLabel="Return" options={types.map((t) => ({ value: t, label: RETURN_TYPES.find((r) => r.value === t)!.label }))} value={type} onValueChange={(v) => setType(v as ReturnType)} />
      </div>
      <div className="grid gap-1.5">
        <Label>Financial year</Label>
        <FancySelect ariaLabel="Financial year of the return" options={years.map((y) => ({ value: y, label: `FY ${y}` }))} value={year} onValueChange={setYear} />
      </div>
      <div className="grid gap-1.5">
        <Label>Period</Label>
        <FancySelect name="period" ariaLabel="Period of the return" options={choices} value={current} onValueChange={setPeriod} />
        {due && <span className="text-xs text-muted-foreground">Due on {dmy(due)}</span>}
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="filedAt">Filed on</Label>
        <Input id="filedAt" name="filedAt" type="date" defaultValue={today} max={today} required />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="arn">ARN</Label>
        <Input id="arn" name="arn" placeholder="AA0711260012345" maxLength={20} />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="taxPaid">Tax paid in cash (₹)</Label>
        <Input id="taxPaid" name="taxPaid" type="number" step="0.01" min="0" defaultValue="0" />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="interest">Interest paid (₹)</Label>
        <Input id="interest" name="interest" type="number" step="0.01" min="0" defaultValue="0" />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="lateFee">Late fee paid (₹)</Label>
        <Input id="lateFee" name="lateFee" type="number" step="0.01" min="0" defaultValue="0" />
      </div>
      <div className="flex items-center gap-3 sm:col-span-2 lg:col-span-4">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Mark as filed"}
        </Button>
        {done && <span className="text-sm text-emerald-600">{done}</span>}
        <Err text={error} />
      </div>
    </form>
  );
}

function ActionButton({ label, title, run, variant = "outline", icon }: { label: string; title: string; run: () => Promise<{ ok: boolean; error?: string }>; variant?: "outline" | "destructive" | "default"; icon?: React.ReactNode }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  return (
    <span className="inline-flex flex-col items-end gap-1">
      <Button
        type="button"
        size="sm"
        variant={variant}
        title={title}
        disabled={pending}
        onClick={() =>
          start(async () => {
            const res = await run();
            if (res.ok) router.refresh();
            else setError(res.error ?? "Could not save");
          })
        }
      >
        {icon}
        {pending ? "…" : label}
      </Button>
      <Err text={error} />
    </span>
  );
}

export function UnmarkFiledButton({ id, label }: { id: number; label: string }) {
  return <ActionButton label="Remove" title={`Remove the filing of ${label}`} icon={<Undo2 className="size-3.5" />} run={() => unmarkFiled(id)} />;
}

export function ReverseItcButton({ id }: { id: number }) {
  return <ActionButton label="Reverse credit" title="Record the reversal of this bill's credit today" variant="destructive" run={() => reverseItc(id)} />;
}

export function ReclaimItcButton({ id }: { id: number }) {
  return <ActionButton label="Reclaim credit" title="Claim the credit again now that the bill is paid" variant="default" run={() => reclaimItc(id)} />;
}

const NUM = (s: string) => Number(s) || 0;

/** Rule 42 calculator with the period's figures filled in, and recording the reversal for a month. */
export function Rule42Form({ month, monthLabel, common, exempt, total, recorded }: { month: string | null; monthLabel: string; common: Tax; exempt: number; total: number; recorded: Tax }) {
  const router = useRouter();
  const [c, setC] = useState({ i: String(common.iamt), c: String(common.camt), s: String(common.samt), cs: String(common.csamt) });
  const [e, setE] = useState(String(exempt));
  const [f, setF] = useState(String(total));
  const [nonBusiness, setNonBusiness] = useState(false);
  const [capital, setCapital] = useState("0");
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [pending, start] = useTransition();
  const r = rule42({ common: { txval: 0, iamt: NUM(c.i), camt: NUM(c.c), samt: NUM(c.s), csamt: NUM(c.cs) }, exemptTurnover: NUM(e), totalTurnover: NUM(f), nonBusiness });
  const r43 = rule43(NUM(capital), NUM(e), NUM(f));
  const heads: [keyof typeof c, string, keyof Tax][] = [
    ["i", "IGST", "iamt"],
    ["c", "CGST", "camt"],
    ["s", "SGST", "samt"],
    ["cs", "Cess", "csamt"],
  ];
  return (
    <div className="grid gap-4" data-rule42>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {heads.map(([k, label]) => (
          <div key={k} className="grid gap-1.5">
            <Label htmlFor={`c2-${k}`}>Common credit, {label} (₹)</Label>
            <Input id={`c2-${k}`} type="number" step="0.01" min="0" value={c[k]} onChange={(ev) => setC({ ...c, [k]: ev.target.value })} />
          </div>
        ))}
        <div className="grid gap-1.5">
          <Label htmlFor="r42-e">Exempt turnover (₹)</Label>
          <Input id="r42-e" type="number" step="0.01" min="0" value={e} onChange={(ev) => setE(ev.target.value)} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="r42-f">Total turnover (₹)</Label>
          <Input id="r42-f" type="number" step="0.01" min="0" value={f} onChange={(ev) => setF(ev.target.value)} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="r43-tc">Credit on common capital goods (₹)</Label>
          <Input id="r43-tc" type="number" step="0.01" min="0" value={capital} onChange={(ev) => setCapital(ev.target.value)} />
        </div>
        <label className="flex items-center gap-2 self-end pb-2 text-sm">
          <input type="checkbox" checked={nonBusiness} onChange={(ev) => setNonBusiness(ev.target.checked)} />
          Also used for non-business purposes (5%)
        </label>
      </div>
      <div className="rounded-xl border bg-muted/30 p-3 text-sm" data-rule42-result>
        <p>
          Exempt share E / F: <b>{(r.share * 100).toFixed(2)}%</b>. Rule 42 reversal (D1{nonBusiness ? " + D2" : ""}):{" "}
          <b>{money2(r.reversal.iamt + r.reversal.camt + r.reversal.samt + r.reversal.csamt)}</b> (IGST {money2(r.reversal.iamt)}, CGST {money2(r.reversal.camt)}, SGST {money2(r.reversal.samt)}, cess {money2(r.reversal.csamt)}).
        </p>
        <p className="mt-1">
          Rule 43: credit on capital goods spread over 60 months is {money2(r43.monthly)} a month, of which <b>{money2(r43.reversal)}</b> is reversed this month (add it to the CGST and SGST
          or IGST above as it was charged).
        </p>
        <p className="mt-1 text-muted-foreground">
          Recorded for {monthLabel}: {money2(recorded.iamt + recorded.camt + recorded.samt + recorded.csamt)}.
        </p>
      </div>
      {month ? (
        <form
          className="flex flex-wrap items-center gap-3"
          onSubmit={(ev) => {
            ev.preventDefault();
            const fd = new FormData();
            fd.set("month", month);
            fd.set("iamt", String(r.reversal.iamt));
            fd.set("camt", String(r.reversal.camt));
            fd.set("samt", String(r.reversal.samt));
            fd.set("csamt", String(r.reversal.csamt));
            setError("");
            setDone("");
            start(async () => {
              const res = await saveRule42(fd);
              if (res.ok) {
                setDone("Recorded. GSTR-3B table 4 (B)(1) now includes it.");
                router.refresh();
              } else setError(res.error ?? "Could not save");
            });
          }}
        >
          <Button type="submit" disabled={pending}>
            {pending ? "Saving…" : `Record this reversal for ${monthLabel}`}
          </Button>
          {done && <span className="text-sm text-emerald-600">{done}</span>}
          <Err text={error} />
        </form>
      ) : (
        <p className="text-sm text-muted-foreground">Choose a month (not a quarter) to record the reversal.</p>
      )}
    </div>
  );
}

/** Works out interest and late fee for any return paid or filed late. */
export function InterestCalculator({ today }: { today: string }) {
  const [type, setType] = useState<ReturnType>("GSTR3B");
  const [due, setDue] = useState(today);
  const [paid, setPaid] = useState(today);
  const [tax, setTax] = useState("0");
  const [turnover, setTurnover] = useState("0");
  const [nil, setNil] = useState(false);
  const dueD = new Date(`${due}T00:00:00Z`);
  const paidD = new Date(`${paid}T00:00:00Z`);
  const days = daysLate(dueD, paidD);
  const interest = lateInterest(NUM(tax), dueD, paidD);
  const fee = lateFee(type, days, { nil, turnover: NUM(turnover) });
  return (
    <div className="grid gap-4" data-interest-calculator>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div className="grid gap-1.5">
          <Label>Return</Label>
          <FancySelect ariaLabel="Return for the calculator" options={RETURN_TYPES.map((r) => ({ value: r.value, label: r.label }))} value={type} onValueChange={(v) => setType(v as ReturnType)} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="calc-due">Due date</Label>
          <Input id="calc-due" type="date" value={due} onChange={(e) => setDue(e.target.value)} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="calc-paid">Paid and filed on</Label>
          <Input id="calc-paid" type="date" value={paid} onChange={(e) => setPaid(e.target.value)} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="calc-tax">Tax paid in cash (₹)</Label>
          <Input id="calc-tax" type="number" min="0" step="0.01" value={tax} onChange={(e) => setTax(e.target.value)} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="calc-turnover">Turnover of last year (₹)</Label>
          <Input id="calc-turnover" type="number" min="0" step="1" value={turnover} onChange={(e) => setTurnover(e.target.value)} />
        </div>
        <label className="flex items-center gap-2 self-end pb-2 text-sm">
          <input type="checkbox" checked={nil} onChange={(e) => setNil(e.target.checked)} />
          Nil return
        </label>
      </div>
      <div className="rounded-xl border bg-muted/30 p-3 text-sm" data-interest-result>
        <p>
          {days} {days === 1 ? "day" : "days"} late. Interest at 18% a year: <b>{money2(interest)}</b>.
        </p>
        <p className="mt-1">
          Late fee: <b>{money2(fee.total)}</b>
          {fee.total > 0 && ` (CGST ${money2(fee.cgst)}, SGST ${money2(fee.sgst)}; Rs ${fee.perDay} a day, at most ${money2(fee.cap)})`}.
        </p>
      </div>
    </div>
  );
}

export function PrintButton() {
  return (
    <Button type="button" variant="outline" onClick={() => window.print()} className="print:hidden">
      <Printer className="size-4" /> Print
    </Button>
  );
}
