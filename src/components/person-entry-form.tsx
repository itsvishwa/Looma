"use client";

import { useFormAction } from "./use-form-action";
import { useState } from "react";
import type { FormState } from "@/app/actions/auth";
import { ROLE_LABEL } from "@/lib/domain/people";
import { PERSON_ROLES, type PersonRole } from "@/lib/domain/types";
import { Button, Card, Field, FormError, Input, cn } from "./ui";
import { Picker } from "./picker";
import { Term } from "./term";

export function PersonEntryForm({
  action,
  people,
  accounts,
  today,
  initial,
}: {
  action: (prev: FormState, form: FormData) => Promise<FormState>;
  people: string[];
  accounts: Array<{ id: string; name: string; currency: string }>;
  today: string;
  initial: { name?: string; role?: PersonRole; amount?: string; accountId?: string };
}) {
  const [state, onSubmit, pending] = useFormAction(action);
  const [role, setRole] = useState<PersonRole>(initial.role ?? "lent");
  const [accountId, setAccountId] = useState(initial.accountId ?? accounts[0]?.id ?? "");
  const account = accounts.find((a) => a.id === accountId);
  const out = role === "lent" || role === "paid-for" || role === "repaid-them";
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-5">
      <input type="hidden" name="role" value={role} />
      <Card className="flex flex-col gap-1 p-2" role="radiogroup" aria-label="What happened">
        {PERSON_ROLES.map((r) => (
          <button
            key={r}
            type="button"
            role="radio"
            aria-checked={role === r}
            onClick={() => setRole(r)}
            className={cn("flex items-center gap-3 rounded-2xl px-3 py-2.5 text-left text-[15px] transition-colors", role === r ? "bg-accent-soft font-medium" : "hover:bg-surface-2")}
          >
            <span className={cn("flex size-5 shrink-0 items-center justify-center rounded-full border-2", role === r ? "border-accent" : "border-line")}>
              {role === r && <span className="size-2.5 rounded-full bg-accent" />}
            </span>
            {ROLE_LABEL[r].short}
          </button>
        ))}
      </Card>

      <Card className="flex flex-col gap-4">
        <Field label="Who" htmlFor="name">
          <Input id="name" name="name" list="people-names" defaultValue={initial.name} placeholder="e.g. Asha" required maxLength={60} autoComplete="off" />
          <datalist id="people-names">
            {people.map((p) => (
              <option key={p} value={p} />
            ))}
          </datalist>
        </Field>
        <Field label="Amount" htmlFor="amount">
          <div className="relative">
            <Input id="amount" name="amount" inputMode="decimal" defaultValue={initial.amount} placeholder="0.00" required className="pr-16" />
            <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm text-muted">{account?.currency}</span>
          </div>
        </Field>
        <Field label={out ? "Paid from" : "Into"} htmlFor="accountId">
          <Picker id="accountId" name="accountId" value={accountId} onChange={setAccountId} options={accounts.map((a) => ({ value: a.id, label: a.name, hint: a.currency }))} aria-label="Account" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Date" htmlFor="date">
            <Input id="date" name="date" type="date" defaultValue={today} required />
          </Field>
          <Field label="Note (optional)" htmlFor="note">
            <Input id="note" name="note" maxLength={280} placeholder={role === "paid-for" ? "e.g. Concert ticket" : ""} />
          </Field>
        </div>
      </Card>

      <p className="px-1 text-xs text-muted">
        <Term id="owes-you">This isn&apos;t spending or income</Term>: your account balance changes, and it&apos;s tracked as money between you.
      </p>
      <FormError message={state.error} />
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save"}
      </Button>
    </form>
  );
}
