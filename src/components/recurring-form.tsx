"use client";

import { useFormAction } from "./use-form-action";
import { useMemo, useState } from "react";
import type { FormState } from "@/app/actions/auth";
import type { Category, Frequency, RecurringItem } from "@/lib/domain/types";
import { describeSchedule, nextAfterCount } from "@/lib/domain/recurring";
import { friendlyDate } from "@/lib/domain/dates";
import { Button, Card, Field, FormError, Input, cn } from "./ui";
import { Picker } from "./picker";
import { Term } from "./term";

export interface RFAccount {
  id: string;
  name: string;
  currency: string;
  type: string;
}

export interface RFInitial {
  kind: RecurringItem["kind"];
  amount: string;
  accountId: string;
  toAccountId?: string;
  toAmount?: string;
  categoryId?: string;
  payee?: string;
  note?: string;
  freq: Frequency;
  interval: number;
  startDate: string;
  ends: "never" | "count" | "date";
  endAfter?: string;
  endDate?: string;
  mode: RecurringItem["mode"];
}

const KINDS = [
  { value: "expense", label: "Expense" },
  { value: "income", label: "Income" },
  { value: "transfer", label: "Transfer" },
] as const;

const FREQ_UNIT: Record<Frequency, [string, string]> = {
  monthly: ["month", "months"],
  weekly: ["week", "weeks"],
  yearly: ["year", "years"],
  days: ["day", "days"],
};

export function RecurringForm({
  action,
  accounts,
  categories,
  today,
  initial,
  editing,
}: {
  action: (prev: FormState, form: FormData) => Promise<FormState>;
  accounts: RFAccount[];
  categories: Category[];
  today: string;
  initial: RFInitial;
  editing?: boolean;
}) {
  const [state, onSubmit, pending] = useFormAction(action);
  const [kind, setKind] = useState(initial.kind);
  const [accountId, setAccountId] = useState(initial.accountId);
  const [toAccountId, setToAccountId] = useState(initial.toAccountId ?? "");
  const [categoryId, setCategoryId] = useState(initial.categoryId ?? "");
  const [freq, setFreq] = useState<Frequency>(initial.freq);
  const [every, setEvery] = useState(String(initial.interval));
  const [startDate, setStartDate] = useState(initial.startDate);
  const [ends, setEnds] = useState(initial.ends);
  const [endAfter, setEndAfter] = useState(initial.endAfter ?? "");
  const [endDate, setEndDate] = useState(initial.endDate ?? "");
  const [mode, setMode] = useState(initial.mode);

  const account = accounts.find((a) => a.id === accountId);
  const toAccount = accounts.find((a) => a.id === toAccountId);
  const cross = kind === "transfer" && account && toAccount && account.currency !== toAccount.currency;
  const cats = categories.filter((c) => c.kind === (kind === "income" ? "income" : "expense"));

  const preview = useMemo(() => {
    const n = Math.max(1, Math.floor(Number(every)) || 1);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate)) return null;
    const schedule = {
      freq,
      interval: n,
      startDate,
      ...(ends === "count" && Number(endAfter) > 0 ? { endAfter: Number(endAfter) } : {}),
      ...(ends === "date" && endDate ? { endDate } : {}),
    };
    let first: string | null = null;
    for (let i = 0; i < 2000; i++) {
      const d = nextAfterCount(schedule, i);
      if (!d) break;
      if (d >= today) {
        first = d;
        break;
      }
    }
    return { text: describeSchedule(schedule), first };
  }, [freq, every, startDate, ends, endAfter, endDate, today]);

  const accountOptions = accounts.map((a) => ({ value: a.id, label: a.name, hint: a.currency }));

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-5">
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="mode" value={mode} />
      <input type="hidden" name="ends" value={ends} />

      <div className="flex gap-1 rounded-full bg-surface-2 p-1" role="radiogroup" aria-label="Type">
        {KINDS.map((k) => (
          <button
            key={k.value}
            type="button"
            role="radio"
            aria-checked={kind === k.value}
            onClick={() => {
              setKind(k.value);
              setCategoryId("");
            }}
            className={cn("h-10 flex-1 rounded-full text-sm transition-colors", kind === k.value ? "bg-surface font-medium shadow-soft" : "text-muted hover:text-ink")}
          >
            {k.label}
          </button>
        ))}
      </div>

      <Card className="flex flex-col gap-4">
        <Field label={kind === "transfer" ? "Amount" : "Amount"} htmlFor="amount" hint={mode === "confirm" ? "Your usual amount. You can change it each time." : undefined}>
          <div className="relative">
            <Input id="amount" name="amount" inputMode="decimal" defaultValue={initial.amount} placeholder="0.00" required className="pr-16" />
            <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm text-muted">{account?.currency}</span>
          </div>
        </Field>
        <Field label={kind === "transfer" ? "From" : kind === "income" ? "Into" : "Paid from"} htmlFor="accountId">
          <Picker id="accountId" name="accountId" value={accountId} onChange={setAccountId} options={accountOptions} aria-label="Account" />
        </Field>
        {kind === "transfer" && (
          <Field label="To" htmlFor="toAccountId">
            <Picker
              id="toAccountId"
              name="toAccountId"
              value={toAccountId}
              onChange={setToAccountId}
              placeholder="Choose an account"
              options={accountOptions.filter((o) => o.value !== accountId)}
              aria-label="To account"
            />
          </Field>
        )}
        {cross && (
          <Field label={`Amount received in ${toAccount!.currency} (optional)`} htmlFor="toAmount" hint="Leave empty to use the day's exchange rate.">
            <Input id="toAmount" name="toAmount" inputMode="decimal" defaultValue={initial.toAmount} placeholder="0.00" />
          </Field>
        )}
        {kind !== "transfer" && (
          <Field label={<Term id="category" />} htmlFor="categoryId">
            <Picker
              id="categoryId"
              name="categoryId"
              value={categoryId}
              onChange={setCategoryId}
              placeholder="Choose a category"
              options={[{ value: "", label: "No category" }, ...cats.map((c) => ({ value: c.id, label: c.name, icon: c.icon }))]}
              aria-label="Category"
            />
          </Field>
        )}
        <Field label={kind === "income" ? "From (who pays)" : kind === "transfer" ? "Label (optional)" : <Term id="payee" />} htmlFor="payee">
          <Input id="payee" name="payee" defaultValue={initial.payee} maxLength={80} placeholder={kind === "income" ? "e.g. Employer" : kind === "transfer" ? "e.g. Savings" : "e.g. Netflix"} />
        </Field>
        <Field label="Note (optional)" htmlFor="note">
          <Input id="note" name="note" defaultValue={initial.note} maxLength={280} />
        </Field>
      </Card>

      <Card className="flex flex-col gap-4">
        <div className="grid grid-cols-[auto_5rem_1fr] items-center gap-2">
          <span className="px-1 text-sm font-medium">Every</span>
          <Input name="interval" type="number" min={1} max={365} value={every} onChange={(e) => setEvery(e.target.value)} aria-label="Every how many" className="text-center" />
          <Picker
            name="freq"
            value={freq}
            onChange={(v) => setFreq(v as Frequency)}
            aria-label="Repeat"
            options={(Object.keys(FREQ_UNIT) as Frequency[]).map((f) => ({ value: f, label: FREQ_UNIT[f][Number(every) === 1 ? 0 : 1] }))}
          />
        </div>
        <Field label={editing ? "Counting from" : "First date"} htmlFor="startDate" hint={freq === "monthly" ? "It repeats on this day of the month (short months use their last day)." : undefined}>
          <Input id="startDate" name="startDate" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
        </Field>

        <div>
          <p className="mb-2 px-1 text-sm font-medium">Ends</p>
          <div className="flex flex-wrap gap-2">
            {(
              [
                ["never", "Never"],
                ["count", "After a number of times"],
                ["date", "On a date"],
              ] as const
            ).map(([v, label]) => (
              <button
                key={v}
                type="button"
                onClick={() => setEnds(v)}
                aria-pressed={ends === v}
                className={cn("h-9 rounded-full border px-4 text-sm transition-colors", ends === v ? "border-accent bg-accent-soft font-medium" : "border-line hover:bg-surface-2")}
              >
                {label}
              </button>
            ))}
          </div>
          {ends === "count" && (
            <Input name="endAfter" type="number" min={1} max={1000} value={endAfter} onChange={(e) => setEndAfter(e.target.value)} placeholder="e.g. 12" aria-label="How many times" className="mt-3" />
          )}
          {ends === "date" && <Input name="endDate" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} aria-label="Last date" className="mt-3" />}
        </div>

        {preview && (
          <p className="rounded-2xl bg-surface-2 px-4 py-3 text-sm">
            {preview.text}.{" "}
            {preview.first ? (
              <span className="text-muted">Next: {friendlyDate(preview.first, today)}.</span>
            ) : (
              <span className="text-muted">No dates left: it has ended.</span>
            )}
          </p>
        )}

        {!editing && startDate < today && (
          <label className="flex items-start gap-3 px-1 text-sm">
            <input type="checkbox" name="backfill" className="mt-0.5 size-5 accent-[var(--accent)]" />
            <span>
              Also add the ones between {friendlyDate(startDate, today)} and today
              <span className="block text-xs text-muted">Leave this off if they&apos;re already in Looma or in your opening balance.</span>
            </span>
          </label>
        )}
      </Card>

      <Card className="flex flex-col gap-2 p-2" role="radiogroup" aria-label="How it's added">
        {(
          [
            ["auto", "Add it automatically", "Best for fixed amounts: salary, rent, subscriptions."],
            ["confirm", "Ask me first", "For bills that change, like electricity. It waits on Home for your OK."],
          ] as const
        ).map(([v, title, hint]) => (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={mode === v}
            onClick={() => setMode(v)}
            className={cn("flex items-start gap-3 rounded-2xl p-3 text-left transition-colors", mode === v ? "bg-accent-soft" : "hover:bg-surface-2")}
          >
            <span className={cn("mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border-2", mode === v ? "border-accent" : "border-line")}>
              {mode === v && <span className="size-2.5 rounded-full bg-accent" />}
            </span>
            <span>
              <span className="block text-[15px] font-medium">{title}</span>
              <span className="block text-sm text-muted">{hint}</span>
            </span>
          </button>
        ))}
      </Card>

      <FormError message={state.error} />
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : editing ? "Save changes" : "Save"}
      </Button>
    </form>
  );
}
