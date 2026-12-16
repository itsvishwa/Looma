"use client";

import { useActionState, useState, useTransition } from "react";
import { Check, Pencil, Plus, Trash2 } from "lucide-react";
import type { FormState } from "@/app/actions/auth";
import { deleteBudgetAction, saveBudgetAction } from "@/app/actions/plan";
import { resolveOccurrenceAction } from "@/app/actions/recurring";
import { addToGoalAction } from "@/app/actions/goals";
import type { Category } from "@/lib/domain/types";
import { friendlyDate } from "@/lib/domain/dates";
import { formatMoney, toDecimalString } from "@/lib/money";
import { Button, Input, Progress, cn } from "./ui";
import { Picker } from "./picker";

// ——— "Ask me first" items waiting for an OK ———

export function ConfirmOccurrence({
  id,
  date,
  today,
  title,
  subtitle,
  icon,
  amount,
  currency,
}: {
  id: string;
  date: string;
  today: string;
  title: string;
  subtitle: string;
  icon: string;
  amount: number;
  currency: string;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(resolveOccurrenceAction.bind(null, id, date, currency), {});
  if (state.ok) {
    return (
      <div className="flex items-center gap-3 rounded-2xl px-3 py-3 text-sm text-muted">
        <Check size={16} className="text-positive" /> {title}: {state.message}
      </div>
    );
  }
  return (
    <form action={action} className="flex flex-col gap-3 rounded-2xl px-3 py-3 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-warn-soft text-lg">{icon}</span>
        <span className="min-w-0">
          <span className="block truncate font-medium">{title}</span>
          <span className="block truncate text-sm text-muted">
            {friendlyDate(date, today)} · {subtitle}
          </span>
        </span>
      </div>
      <div className="flex items-center gap-2">
        <Input
          name="amount"
          inputMode="decimal"
          defaultValue={toDecimalString(amount, currency)}
          aria-label={`Amount for ${title}`}
          className="h-10 w-32 text-right tabular-nums"
        />
        <Button disabled={pending} name="intent" value="confirm" className="h-10 shrink-0 px-4 text-sm">
          Add
        </Button>
        <Button variant="ghost" disabled={pending} name="intent" value="skip" className="h-10 shrink-0 px-3 text-sm">
          Skip
        </Button>
      </div>
      {state.error && <p className="text-sm text-negative sm:basis-full">{state.error}</p>}
    </form>
  );
}

// ——— Budgets ———

export function BudgetForm({
  categories,
  baseCurrency,
  initial,
  onDone,
}: {
  categories: Category[];
  baseCurrency: string;
  initial?: { categoryId: string; amount: number; rollover: boolean };
  onDone?: () => void;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(async (prev, form) => {
    const res = await saveBudgetAction(prev, form);
    if (res.ok) onDone?.();
    return res;
  }, {});
  const [categoryId, setCategoryId] = useState(initial?.categoryId ?? "");
  return (
    <form action={action} className="flex flex-col gap-3 rounded-2xl bg-surface-2 p-3">
      <div className="grid gap-2 sm:grid-cols-[1fr_10rem]">
        {initial ? (
          <input type="hidden" name="categoryId" value={initial.categoryId} />
        ) : (
          <Picker
            name="categoryId"
            value={categoryId}
            onChange={setCategoryId}
            placeholder="Choose a category"
            aria-label="Category"
            searchPlaceholder="Search categories"
            options={categories.map((c) => ({ value: c.id, label: c.name, icon: c.icon }))}
            size="sm"
          />
        )}
        <div className="relative">
          <Input
            name="amount"
            inputMode="decimal"
            placeholder="Per month"
            defaultValue={initial ? toDecimalString(initial.amount, baseCurrency) : ""}
            aria-label="Monthly budget"
            required
            className="h-10 bg-surface pr-14 text-sm"
            autoFocus={Boolean(initial)}
          />
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted">{baseCurrency}</span>
        </div>
      </div>
      <label className="flex items-center gap-2.5 px-1 text-sm">
        <input type="checkbox" name="rollover" defaultChecked={initial?.rollover} className="size-5 shrink-0 accent-[var(--accent)]" />
        Carry what&apos;s left (or overspent) into next month
      </label>
      <div className="flex items-center gap-2">
        <Button disabled={pending} className="h-10 px-4 text-sm">
          {initial ? "Save" : "Add budget"}
        </Button>
        {onDone && initial && (
          <Button type="button" variant="ghost" onClick={onDone} className="h-10 px-3 text-sm">
            Cancel
          </Button>
        )}
        {state.error && <span className="text-sm text-negative">{state.error}</span>}
        {state.ok && !initial && <span className="text-sm text-positive">{state.message}</span>}
      </div>
    </form>
  );
}

export function BudgetRowView({
  id,
  category,
  amount,
  rollover,
  baseCurrency,
  spent,
  available,
  carried,
  left,
  percent,
  level,
  editable,
}: {
  id: string;
  category: Category | undefined;
  amount: number;
  rollover: boolean;
  baseCurrency: string;
  spent: number;
  available: number;
  carried: number;
  left: number;
  percent: number;
  level: "calm" | "watch" | "over";
  editable: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [pending, start] = useTransition();
  if (editing && category) {
    return (
      <div className="px-1 py-1">
        <p className="mb-2 px-2 text-sm font-medium">
          {category.icon} {category.name}
        </p>
        <BudgetForm categories={[category]} baseCurrency={baseCurrency} initial={{ categoryId: category.id, amount, rollover }} onDone={() => setEditing(false)} />
      </div>
    );
  }
  const fmt = (n: number) => formatMoney(n, baseCurrency);
  return (
    <div className={cn("group rounded-2xl px-3 py-3", pending && "opacity-50")}>
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
        <span className="min-w-0 max-w-full truncate font-medium">
          {category ? `${category.icon} ${category.name}` : "Deleted category"}
        </span>
        <span className="ml-auto flex shrink-0 items-center gap-1.5">
          <span className="text-sm tabular-nums">
            {fmt(spent)} <span className="text-muted">of {fmt(available)}</span>
          </span>
          {editable && (
            <>
              <button type="button" onClick={() => setEditing(true)} aria-label={`Edit ${category?.name ?? ""} budget`} className="-my-2 rounded-full p-2.5 text-muted hover:bg-surface-2 hover:text-ink">
                <Pencil size={14} />
              </button>
              <button
                type="button"
                onClick={() => start(() => deleteBudgetAction(id))}
                aria-label={`Remove ${category?.name ?? ""} budget`}
                className="-my-2 rounded-full p-2.5 text-muted hover:bg-surface-2 hover:text-negative"
              >
                <Trash2 size={14} />
              </button>
            </>
          )}
        </span>
      </div>
      <Progress value={percent} tone={level === "over" ? "high" : level} />
      <p className={cn("mt-1.5 text-xs", level === "over" ? "text-negative" : level === "watch" ? "text-warn" : "text-muted")}>
        {left >= 0 ? `${fmt(left)} left` : `${fmt(-left)} over`}
        {level === "watch" && " · getting close"}
        {rollover && carried !== 0 && (
          <span className="text-muted">
            {" "}
            · {carried > 0 ? `includes ${fmt(carried)} carried in` : `${fmt(-carried)} overspent earlier`}
          </span>
        )}
      </p>
    </div>
  );
}

// ——— Goals ———

export function GoalAddMoney({ id, baseCurrency }: { id: string; baseCurrency: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(addToGoalAction.bind(null, id), {});
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <Button type="button" variant="soft" onClick={() => setOpen(true)} className="h-10 w-full px-4 text-sm">
        <Plus size={15} /> Add money
      </Button>
    );
  }
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <div className="relative">
        <Input name="amount" inputMode="decimal" autoFocus placeholder="0.00" aria-label="Amount" className="h-10 w-36 bg-surface pr-12 text-sm" />
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted">{baseCurrency}</span>
      </div>
      <Button disabled={pending} name="intent" value="add" className="h-10 shrink-0 px-4 text-sm">
        Add
      </Button>
      <Button variant="ghost" disabled={pending} name="intent" value="remove" className="h-10 shrink-0 px-3 text-sm">
        Take out
      </Button>
      {state.error && <span className="text-sm text-negative">{state.error}</span>}
      {state.ok && <span className="text-sm text-positive">{state.message}</span>}
    </form>
  );
}
