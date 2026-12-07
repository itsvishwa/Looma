"use client";

import { useActionState, useState } from "react";
import { Landmark, Banknote, CreditCard } from "lucide-react";
import type { FormState } from "@/app/actions/auth";
import { Button, Card, Field, FormError, Input, cn } from "./ui";
import { Picker } from "./picker";
import { currencyOptions } from "@/lib/currency-options";
import { Term } from "./term";
import { SOFT_COLORS, type Account, type AccountType } from "@/lib/domain/types";
import { toDecimalString } from "@/lib/money";

const TYPE_OPTIONS: Array<{ type: AccountType; label: string; icon: typeof Landmark; hint: string }> = [
  { type: "bank", label: "Bank", icon: Landmark, hint: "Savings or current account" },
  { type: "cash", label: "Cash", icon: Banknote, hint: "Wallet, piggy bank" },
  { type: "credit_card", label: "Credit card", icon: CreditCard, hint: "Track what you owe" },
];

export function AccountForm({
  action,
  currencies,
  baseCurrency,
  today,
  initial,
  currencyLocked,
  welcome,
}: {
  action: (prev: FormState, form: FormData) => Promise<FormState>;
  currencies: string[];
  baseCurrency: string;
  today: string;
  initial?: Account;
  currencyLocked?: boolean;
  welcome?: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const [type, setType] = useState<AccountType>(initial?.type ?? "bank");
  const [currency, setCurrency] = useState(initial?.currency ?? baseCurrency);
  const [color, setColor] = useState(initial?.color ?? SOFT_COLORS[0]);
  const fe = state.fieldErrors ?? {};
  const isCard = type === "credit_card";

  const initialBalance = initial
    ? toDecimalString(initial.type === "credit_card" ? Math.abs(initial.openingBalance) : initial.openingBalance, initial.currency)
    : "";

  return (
    <form action={formAction} className="flex flex-col gap-5">
      {welcome && <input type="hidden" name="welcome" value="1" />}
      <input type="hidden" name="type" value={type} />
      <input type="hidden" name="color" value={color} />

      <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Account type">
        {TYPE_OPTIONS.map(({ type: t, label, icon: Icon, hint }) => (
          <button
            key={t}
            type="button"
            role="radio"
            aria-checked={type === t}
            onClick={() => setType(t)}
            className={cn(
              "flex flex-col items-center gap-1 rounded-2xl border p-3 text-center transition-colors",
              type === t ? "border-accent bg-accent-soft" : "border-line bg-surface hover:bg-surface-2",
            )}
          >
            <Icon size={20} strokeWidth={1.8} className={type === t ? "text-accent" : "text-muted"} />
            <span className="text-sm font-medium">{label}</span>
            <span className="hidden text-[11px] text-muted sm:block">{hint}</span>
          </button>
        ))}
      </div>
      {fe.type && <p className="-mt-3 px-1 text-sm text-negative">{fe.type}</p>}

      <Card className="flex flex-col gap-4">
        <Field label="Name" htmlFor="name" error={fe.name}>
          <Input
            id="name"
            name="name"
            defaultValue={initial?.name}
            placeholder={isCard ? "e.g. HSBC Visa" : type === "cash" ? "e.g. Wallet" : "e.g. Salary account"}
            required
            maxLength={60}
          />
        </Field>
        {type !== "cash" && (
          <Field label="Bank (optional)" htmlFor="institution" error={fe.institution}>
            <Input id="institution" name="institution" defaultValue={initial?.institution} placeholder="e.g. Commercial Bank" maxLength={60} />
          </Field>
        )}
        <Field
          label="Currency"
          htmlFor="currency"
          error={fe.currency}
          hint={currencyLocked ? "Locked, because this account already has transactions." : undefined}
        >
          <Picker id="currency" name="currency" value={currency} onChange={setCurrency} disabled={currencyLocked} options={currencyOptions(currencies)} searchPlaceholder="Search currencies" aria-label="Currency" />
        </Field>
      </Card>

      <Card className="flex flex-col gap-4">
        <Field
          label={
            isCard ? (
              <Term id="balance">Amount you owe right now</Term>
            ) : (
              <Term id="opening-balance">Current balance</Term>
            )
          }
          htmlFor="balance"
          error={fe.balance}
          hint={isCard ? "Check your banking app. Enter 0 if it's fully paid." : "What your bank app shows today."}
        >
          <Input id="balance" name="balance" inputMode="decimal" defaultValue={initialBalance} placeholder="0.00" />
        </Field>
        <Field label="As of" htmlFor="openingDate" error={fe.openingDate} hint="Transactions before this date are already included in the balance above.">
          <Input id="openingDate" name="openingDate" type="date" defaultValue={initial?.openingDate ?? today} required />
        </Field>
      </Card>

      {isCard && (
        <Card className="flex flex-col gap-4">
          <Field label={<Term id="credit-limit" />} htmlFor="creditLimit" error={fe.creditLimit}>
            <Input
              id="creditLimit"
              name="creditLimit"
              inputMode="decimal"
              placeholder="e.g. 250000"
              defaultValue={initial?.card ? toDecimalString(initial.card.creditLimit, initial.currency) : ""}
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={<Term id="statement-date">Statement day</Term>} htmlFor="statementDay" error={fe.statementDay}>
              <Input id="statementDay" name="statementDay" type="number" min={1} max={31} placeholder="e.g. 20" defaultValue={initial?.card?.statementDay} />
            </Field>
            <Field label={<Term id="due-date">Due day</Term>} htmlFor="dueDay" error={fe.dueDay}>
              <Input id="dueDay" name="dueDay" type="number" min={1} max={31} placeholder="e.g. 5" defaultValue={initial?.card?.dueDay} />
            </Field>
          </div>
          <Field label={<Term id="apr">Interest rate per year (optional)</Term>} htmlFor="apr" error={fe.apr} hint="Usually printed on your statement, e.g. 24%.">
            <div className="relative">
              <Input id="apr" name="apr" inputMode="decimal" placeholder="e.g. 24" defaultValue={initial?.card?.apr} className="pr-10" />
              <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-muted">%</span>
            </div>
          </Field>
          <div>
            <p className="mb-1.5 px-1 text-sm font-medium">
              <Term id="minimum-due">Minimum payment rule (optional)</Term>
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div className="relative">
                <Input
                  id="minPct"
                  name="minPct"
                  inputMode="decimal"
                  placeholder="e.g. 5"
                  aria-label="Minimum payment percentage"
                  defaultValue={initial?.card?.minPaymentPercent}
                  className="pr-10"
                />
                <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-muted">%</span>
              </div>
              <Input
                id="minFloor"
                name="minFloor"
                inputMode="decimal"
                placeholder="but at least…"
                aria-label="Minimum payment floor"
                defaultValue={initial?.card?.minPaymentFloor !== undefined ? toDecimalString(initial.card.minPaymentFloor, initial.currency) : ""}
              />
            </div>
            {fe.minPct || fe.minFloor ? (
              <p className="mt-1.5 px-1 text-sm text-negative">{fe.minPct ?? fe.minFloor}</p>
            ) : (
              <p className="mt-1.5 px-1 text-xs text-muted">From your statement, e.g. &quot;5% or 1,000, whichever is higher&quot;. Leave empty if unsure.</p>
            )}
          </div>
        </Card>
      )}

      <Card className="flex flex-col gap-4">
        <div>
          <p className="mb-2 px-1 text-sm font-medium">Colour</p>
          <div className="flex flex-wrap gap-2.5 px-1">
            {SOFT_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Colour ${c}`}
                aria-pressed={color === c}
                onClick={() => setColor(c)}
                className={cn("size-8 rounded-full transition-transform", color === c && "scale-110 ring-2 ring-ink/70 ring-offset-2 ring-offset-surface")}
                style={{ background: c }}
              />
            ))}
          </div>
        </div>
        <label className="flex items-center justify-between gap-4 px-1">
          <span className="text-sm">
            <span className="font-medium">
              Count in <Term id="net-worth" />
            </span>
            <span className="block text-xs text-muted">Turn off for money that isn&apos;t really yours, like money you&apos;re holding for someone.</span>
          </span>
          <input type="checkbox" name="includeInNetWorth" defaultChecked={initial?.includeInNetWorth ?? true} className="size-5 accent-[var(--accent)]" />
        </label>
      </Card>

      <FormError message={state.error} />
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : initial ? "Save changes" : "Add account"}
      </Button>
    </form>
  );
}
