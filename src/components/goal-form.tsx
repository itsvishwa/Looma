"use client";

import { useFormAction } from "./use-form-action";
import { useState } from "react";
import type { FormState } from "@/app/actions/auth";
import { Button, Card, Field, FormError, Input, cn } from "./ui";
import { Term } from "./term";

const ICONS = ["🎯", "🏝️", "🏠", "🚗", "🎓", "💍", "🛡️", "💻", "👶", "🎁", "🌱", "✈️"];

export interface GFInitial {
  name: string;
  icon: string;
  target: string;
  targetDate?: string;
  accountIds: string[];
  saved: string;
}

export function GoalForm({
  action,
  accounts,
  baseCurrency,
  initial,
  editing,
}: {
  action: (prev: FormState, form: FormData) => Promise<FormState>;
  accounts: Array<{ id: string; name: string; hint: string }>;
  baseCurrency: string;
  initial: GFInitial;
  editing?: boolean;
}) {
  const [state, onSubmit, pending] = useFormAction(action);
  const [icon, setIcon] = useState(initial.icon);
  const [track, setTrack] = useState<"accounts" | "manual">(initial.accountIds.length ? "accounts" : "manual");
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-5">
      <input type="hidden" name="icon" value={icon} />
      <input type="hidden" name="track" value={track} />
      <Card className="flex flex-col gap-4">
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Icon">
          {ICONS.map((i) => (
            <button
              key={i}
              type="button"
              role="radio"
              aria-checked={icon === i}
              aria-label={`Icon ${i}`}
              onClick={() => setIcon(i)}
              className={cn("flex size-10 items-center justify-center rounded-full text-lg transition-colors", icon === i ? "bg-accent-soft ring-2 ring-accent" : "bg-surface-2 hover:bg-line")}
            >
              {i}
            </button>
          ))}
        </div>
        <Field label="What are you saving for?" htmlFor="name">
          <Input id="name" name="name" defaultValue={initial.name} placeholder="e.g. Emergency fund" maxLength={60} required />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Target" htmlFor="target">
            <div className="relative">
              <Input id="target" name="target" inputMode="decimal" defaultValue={initial.target} placeholder="0.00" required className="pr-14" />
              <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm text-muted">{baseCurrency}</span>
            </div>
          </Field>
          <Field label="By (optional)" htmlFor="targetDate">
            <Input id="targetDate" name="targetDate" type="date" defaultValue={initial.targetDate} />
          </Field>
        </div>
      </Card>

      <Card className="flex flex-col gap-2 p-2" role="radiogroup" aria-label="How progress is tracked">
        {(
          [
            ["accounts", "Count money in my accounts", "Pick a savings account or deposit. Its balance is your progress."],
            ["manual", "I'll add money by hand", "Note what you put aside, whenever you do."],
          ] as const
        ).map(([v, title, hint]) => (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={track === v}
            onClick={() => setTrack(v)}
            className={cn("flex items-start gap-3 rounded-2xl p-3 text-left transition-colors", track === v ? "bg-accent-soft" : "hover:bg-surface-2")}
          >
            <span className={cn("mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border-2", track === v ? "border-accent" : "border-line")}>
              {track === v && <span className="size-2.5 rounded-full bg-accent" />}
            </span>
            <span>
              <span className="block text-[15px] font-medium">{title}</span>
              <span className="block text-sm text-muted">{hint}</span>
            </span>
          </button>
        ))}
        {track === "accounts" ? (
          <div className="flex flex-col gap-1 px-3 pb-2">
            {accounts.length === 0 && <p className="text-sm text-muted">Add a bank account or deposit first.</p>}
            {accounts.map((a) => (
              <label key={a.id} className="flex min-h-11 items-center gap-3 rounded-xl px-1 py-2 text-sm">
                <input type="checkbox" name="accountIds" value={a.id} defaultChecked={initial.accountIds.includes(a.id)} className="size-5 shrink-0 accent-[var(--accent)]" />
                <span className="min-w-0 flex-1 truncate">{a.name}</span>
                <span className="shrink-0 text-muted tabular-nums">{a.hint}</span>
              </label>
            ))}
          </div>
        ) : (
          <div className="px-3 pb-3">
            <Field label="Saved so far" htmlFor="saved">
              <Input id="saved" name="saved" inputMode="decimal" defaultValue={initial.saved} placeholder="0.00" />
            </Field>
          </div>
        )}
      </Card>

      <p className="px-1 text-xs text-muted">
        <Term id="goal" /> amounts are in your base currency ({baseCurrency}).
      </p>
      <FormError message={state.error} />
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : editing ? "Save changes" : "Create goal"}
      </Button>
    </form>
  );
}
