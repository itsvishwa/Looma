"use client";

import { useFormAction } from "./use-form-action";
import { useState } from "react";
import { Landmark, Banknote, CreditCard, HandCoins, PiggyBank } from "lucide-react";
import type { FormState } from "@/app/actions/auth";
import { Button, Card, Field, FormError, Input, cn } from "./ui";
import { Picker } from "./picker";
import { currencyOptions } from "@/lib/currency-options";
import { Term } from "./term";
import { SOFT_COLORS, isDebtAccount, type Account, type AccountType } from "@/lib/domain/types";
import { formatMoney, parseAmount, toDecimalString } from "@/lib/money";
import { emiFor, scheduledBalance } from "@/lib/domain/loan";
import { maturityValue } from "@/lib/domain/fd";
import { addMonths, formatDate } from "@/lib/domain/dates";

const TYPE_OPTIONS: Array<{ type: AccountType; label: string; icon: typeof Landmark; hint: string }> = [
  { type: "bank", label: "Bank", icon: Landmark, hint: "Savings or current account" },
  { type: "cash", label: "Cash", icon: Banknote, hint: "Wallet, piggy bank" },
  { type: "credit_card", label: "Credit card", icon: CreditCard, hint: "Track what you owe" },
  { type: "loan", label: "Loan", icon: HandCoins, hint: "Home, car, personal" },
  { type: "fixed_deposit", label: "Fixed deposit", icon: PiggyBank, hint: "Money locked for a term" },
];

export interface AFAccount {
  id: string;
  name: string;
  currency: string;
  type: AccountType;
}

export function AccountForm({
  action,
  currencies,
  baseCurrency,
  today,
  initial,
  currencyLocked,
  welcome,
  otherAccounts = [],
  initialType,
}: {
  action: (prev: FormState, form: FormData) => Promise<FormState>;
  currencies: string[];
  baseCurrency: string;
  today: string;
  initial?: Account;
  currencyLocked?: boolean;
  welcome?: boolean;
  /** Other accounts, for "pay from" / "pay out to" choices. */
  otherAccounts?: AFAccount[];
  initialType?: AccountType;
}) {
  const [state, onSubmit, pending] = useFormAction(action);
  const [type, setType] = useState<AccountType>(initial?.type ?? initialType ?? "bank");
  const [currency, setCurrency] = useState(initial?.currency ?? baseCurrency);
  const [color, setColor] = useState(initial?.color ?? SOFT_COLORS[0]);
  const fe = state.fieldErrors ?? {};
  const isCard = type === "credit_card";
  const isLoan = type === "loan";
  const isFd = type === "fixed_deposit";

  const initialBalance = initial
    ? initial.fd
      ? toDecimalString(initial.fd.principal, initial.currency)
      : toDecimalString(isDebtAccount(initial.type) ? Math.abs(initial.openingBalance) : initial.openingBalance, initial.currency)
    : "";
  const [openingDate, setOpeningDate] = useState(initial?.openingDate ?? today);
  const [balance, setBalance] = useState(initialBalance);

  // Card: part of what's owed may be an installment plan, billed a month at a time.
  const [hasPlan, setHasPlan] = useState(false);
  const [planMonthly, setPlanMonthly] = useState("");
  const [planLeft, setPlanLeft] = useState("");
  const [planExact, setPlanExact] = useState("");
  const planCalc = (() => {
    const monthly = parseAmount(planMonthly, currency);
    const left = Number(planLeft);
    if (!monthly || monthly <= 0 || !Number.isInteger(left) || left < 1) return null;
    const exact = planExact.trim() ? parseAmount(planExact, currency) : null;
    const toCome = exact && exact > 0 ? exact : monthly * left;
    const owed = Math.abs(parseAmount(balance, currency) ?? 0);
    return { toCome, owed, statement: owed - toCome };
  })();

  // Loan: live EMI and what's left on schedule.
  const [loanPrincipal, setLoanPrincipal] = useState(initial?.loan ? toDecimalString(initial.loan.principal, initial.currency) : "");
  const [loanRate, setLoanRate] = useState(initial?.loan ? String(initial.loan.annualRate) : "");
  const [rateType, setRateType] = useState<"reducing" | "flat">(initial?.loan?.rateType ?? "reducing");
  const [tenure, setTenure] = useState(initial?.loan ? String(initial.loan.tenureMonths) : "");
  const [firstPayment, setFirstPayment] = useState(initial?.loan?.firstPaymentDate ?? addMonths(today, 1));
  const [emi, setEmi] = useState(initial?.loan ? toDecimalString(initial.loan.emi, initial.currency) : "");
  const loanCalc = (() => {
    const p = parseAmount(loanPrincipal || "", currency);
    const r = Number(loanRate);
    const n = Number(tenure);
    if (!p || p <= 0 || !Number.isFinite(r) || r < 0 || !Number.isInteger(n) || n < 1) return null;
    const terms = { principal: p, annualRate: r, rateType, tenureMonths: n };
    const typed = emi.trim() ? parseAmount(emi, currency) : null;
    const e = typed && typed > 0 ? typed : emiFor(terms);
    return { suggested: emiFor(terms), owedNow: scheduledBalance({ ...terms, emi: e, firstPaymentDate: firstPayment }, openingDate) };
  })();

  // Fixed deposit: live maturity value.
  const [fdRate, setFdRate] = useState(initial?.fd ? String(initial.fd.annualRate) : "");
  const [compounding, setCompounding] = useState(initial?.fd?.compounding ?? "maturity");
  const [maturityDate, setMaturityDate] = useState(initial?.fd?.maturityDate ?? addMonths(today, 12));
  const fdCalc = (() => {
    const p = parseAmount(balance || "", currency);
    const r = Number(fdRate);
    if (!p || p <= 0 || !fdRate || !Number.isFinite(r) || maturityDate <= openingDate) return null;
    return maturityValue({ principal: p, annualRate: r, compounding, startDate: openingDate, maturityDate });
  })();
  const sameCurrency = otherAccounts.filter((a) => (a.type === "bank" || a.type === "cash") && a.currency === currency);
  const cashOptions = sameCurrency.map((a) => ({ value: a.id, label: a.name }));

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-5">
      {welcome && <input type="hidden" name="welcome" value="1" />}
      <input type="hidden" name="type" value={type} />
      <input type="hidden" name="color" value={color} />

      <div className="grid grid-cols-6 gap-2 sm:grid-cols-5" role="radiogroup" aria-label="Account type">
        {TYPE_OPTIONS.map(({ type: t, label, icon: Icon, hint }, i) => (
          <button
            key={t}
            type="button"
            role="radio"
            aria-checked={type === t}
            onClick={() => setType(t)}
            className={cn(
              // Phones: three across, then two wider tiles, so both rows fill the width.
              "flex flex-col items-center gap-1 rounded-2xl border p-3 text-center transition-colors sm:col-span-1",
              i < 3 ? "col-span-2" : "col-span-3",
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
            placeholder={isCard ? "e.g. HSBC Visa" : type === "cash" ? "e.g. Wallet" : isLoan ? "e.g. Car loan" : isFd ? "e.g. 1-year FD" : "e.g. Salary account"}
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
            ) : isLoan ? (
              <Term id="balance">Amount you still owe</Term>
            ) : isFd ? (
              <Term id="principal">Amount deposited</Term>
            ) : (
              <Term id="opening-balance">Current balance</Term>
            )
          }
          htmlFor="balance"
          error={fe.balance}
          hint={
            isCard
              ? "Everything you owe, including installments that aren't billed yet. Check your banking app; 0 if it's fully paid."
              : isLoan
                ? loanCalc
                  ? `Leave empty to use ${formatMoney(loanCalc.owedNow, currency)}, what's left if every payment was on time.`
                  : "From your loan statement or banking app."
                : isFd
                  ? undefined
                  : "What your bank app shows today."
          }
        >
          <Input id="balance" name="balance" inputMode="decimal" value={balance} onChange={(e) => setBalance(e.target.value)} placeholder="0.00" />
        </Field>
        <Field
          label={isFd ? "Started on" : "As of"}
          htmlFor="openingDate"
          error={fe.openingDate}
          hint={isFd ? undefined : "Transactions before this date are already included in the balance above."}
        >
          <Input id="openingDate" name="openingDate" type="date" value={openingDate} onChange={(e) => setOpeningDate(e.target.value)} required />
        </Field>
        {isFd && !initial && cashOptions.length > 0 && (
          <Field label="Paid from (optional)" htmlFor="fundedFrom" error={fe.fundedFrom} hint="Records the money moving out of that account on the start date.">
            <Picker id="fundedFrom" name="fundedFrom" defaultValue="" options={[{ value: "", label: "It's already accounted for" }, ...cashOptions]} aria-label="Paid from" />
          </Field>
        )}
      </Card>

      {isLoan && (
        <Card className="flex flex-col gap-4">
          <Field label={<Term id="principal">Amount borrowed</Term>} htmlFor="loanPrincipal" error={fe.loanPrincipal}>
            <Input id="loanPrincipal" name="loanPrincipal" inputMode="decimal" value={loanPrincipal} onChange={(e) => setLoanPrincipal(e.target.value)} placeholder="e.g. 2500000" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={<Term id="interest">Interest per year</Term>} htmlFor="loanRate" error={fe.loanRate}>
              <div className="relative">
                <Input id="loanRate" name="loanRate" inputMode="decimal" value={loanRate} onChange={(e) => setLoanRate(e.target.value)} placeholder="e.g. 12.5" className="pr-10" />
                <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm text-muted">%</span>
              </div>
            </Field>
            <Field label="Months" htmlFor="tenure" error={fe.tenure}>
              <Input id="tenure" name="tenure" type="number" min={1} max={600} value={tenure} onChange={(e) => setTenure(e.target.value)} placeholder="e.g. 60" />
            </Field>
          </div>
          <Field label={<Term id="reducing-balance">How interest is charged</Term>} htmlFor="rateType">
            <Picker
              id="rateType"
              name="rateType"
              value={rateType}
              onChange={(v) => setRateType(v as "reducing" | "flat")}
              aria-label="How interest is charged"
              options={[
                { value: "reducing", label: "On what's left (reducing balance)" },
                { value: "flat", label: "On the original amount (flat rate)" },
              ]}
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="First payment" htmlFor="firstPayment" error={fe.firstPayment}>
              <Input id="firstPayment" name="firstPayment" type="date" value={firstPayment} onChange={(e) => setFirstPayment(e.target.value)} />
            </Field>
            <Field label={<Term id="emi">Monthly payment</Term>} htmlFor="emi" error={fe.emi}>
              <Input
                id="emi"
                name="emi"
                inputMode="decimal"
                value={emi}
                onChange={(e) => setEmi(e.target.value)}
                placeholder={loanCalc ? toDecimalString(loanCalc.suggested, currency) : "Auto"}
              />
            </Field>
          </div>
          {loanCalc && !emi.trim() && (
            <p className="-mt-2 px-1 text-xs text-muted">
              Looma works it out as {formatMoney(loanCalc.suggested, currency)} a month. If your bank says a slightly different amount, type theirs.
            </p>
          )}
          {cashOptions.length > 0 && (
            <Field label="Usually paid from (optional)" htmlFor="payFrom" hint="Used for the cash-flow forecast.">
              <Picker
                id="payFrom"
                name="payFrom"
                defaultValue={initial?.loan?.payFromAccountId ?? ""}
                options={[{ value: "", label: "Not set" }, ...cashOptions]}
                aria-label="Usually paid from"
              />
            </Field>
          )}
        </Card>
      )}

      {isFd && (
        <Card className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label={<Term id="interest">Interest per year</Term>} htmlFor="fdRate" error={fe.fdRate}>
              <div className="relative">
                <Input id="fdRate" name="fdRate" inputMode="decimal" value={fdRate} onChange={(e) => setFdRate(e.target.value)} placeholder="e.g. 9.5" className="pr-10" />
                <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm text-muted">%</span>
              </div>
            </Field>
            <Field label={<Term id="maturity">Matures on</Term>} htmlFor="maturityDate" error={fe.maturityDate}>
              <Input id="maturityDate" name="maturityDate" type="date" value={maturityDate} onChange={(e) => setMaturityDate(e.target.value)} />
            </Field>
          </div>
          <Field label={<Term id="compounding">Interest is added</Term>} htmlFor="compounding">
            <Picker
              id="compounding"
              name="compounding"
              value={compounding}
              onChange={(v) => setCompounding(v as typeof compounding)}
              aria-label="Interest is added"
              options={[
                { value: "maturity", label: "At the end (maturity)" },
                { value: "monthly", label: "Every month" },
                { value: "quarterly", label: "Every 3 months" },
                { value: "yearly", label: "Every year" },
              ]}
            />
          </Field>
          {fdCalc !== null && (
            <p className="rounded-2xl bg-surface-2 px-4 py-3 text-sm">
              On {formatDate(maturityDate, { day: "numeric", month: "short", year: "numeric" })} it&apos;s worth about{" "}
              <strong>{formatMoney(fdCalc, currency)}</strong>
              <span className="text-muted"> ({formatMoney(fdCalc - (parseAmount(balance, currency) ?? 0), currency)} interest)</span>.
            </p>
          )}
          {cashOptions.length > 0 && (
            <Field label="Pays out to (optional)" htmlFor="payout" hint="Where the money goes when it matures.">
              <Picker id="payout" name="payout" defaultValue={initial?.fd?.payoutAccountId ?? ""} options={[{ value: "", label: "Not set" }, ...cashOptions]} aria-label="Pays out to" />
            </Field>
          )}
          <label className="flex items-center justify-between gap-4 px-1">
            <span className="text-sm">
              <span className="font-medium">Renews automatically</span>
              <span className="block text-xs text-muted">If the bank locks it again for the same term when it matures.</span>
            </span>
            <input type="checkbox" name="autoRenew" defaultChecked={initial?.fd?.autoRenew} className="size-5 accent-[var(--accent)]" />
          </label>
        </Card>
      )}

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
              <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm text-muted">%</span>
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
                <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm text-muted">%</span>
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

      {isCard && !initial && (
        <Card className="flex flex-col gap-4">
          <label className="flex items-start gap-3">
            <input
              type="checkbox"
              name="hasPlan"
              checked={hasPlan}
              onChange={(e) => setHasPlan(e.target.checked)}
              className="mt-0.5 size-5 shrink-0 accent-[var(--accent)]"
            />
            <span>
              <span className="block text-sm font-medium">
                Part of this is on an <Term id="installment-plan">installment plan</Term>
              </span>
              <span className="block text-xs text-muted">
                Like a phone over 12 months. You owe all of it, but each statement only bills one installment.
              </span>
            </span>
          </label>
          {hasPlan && (
            <>
              <Field label="What it's for" htmlFor="planName" hint="Optional, e.g. Phone.">
                <Input id="planName" name="planName" placeholder="e.g. Phone" maxLength={60} />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Monthly installment" htmlFor="planMonthly" error={fe.planMonthly}>
                  <Input id="planMonthly" name="planMonthly" inputMode="decimal" value={planMonthly} onChange={(e) => setPlanMonthly(e.target.value)} placeholder="e.g. 36083" />
                </Field>
                <Field label="Still to come" htmlFor="planLeft" error={fe.planLeft}>
                  <div className="relative">
                    <Input id="planLeft" name="planLeft" type="number" min={1} max={120} value={planLeft} onChange={(e) => setPlanLeft(e.target.value)} placeholder="e.g. 9" className="pr-20" />
                    <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm text-muted">months</span>
                  </div>
                </Field>
              </div>
              <p className="-mt-2 px-1 text-xs text-muted">Count only the installments that aren&apos;t on a statement yet.</p>
              <Field
                label="Exact amount still to be billed (optional)"
                htmlFor="planExact"
                error={fe.planExact}
                hint="Banks often round the last installment. If your statement shows the plan's remaining balance, enter it here."
              >
                <Input id="planExact" name="planExact" inputMode="decimal" value={planExact} onChange={(e) => setPlanExact(e.target.value)} placeholder={planCalc ? toDecimalString(planCalc.toCome, currency) : "0.00"} />
              </Field>
              {planCalc && planCalc.owed > 0 && (
                <p className={cn("rounded-2xl px-4 py-3 text-sm", planCalc.statement < 0 ? "bg-rose-soft text-negative" : "bg-accent-soft")}>
                  {planCalc.statement < 0 ? (
                    <>That&apos;s more than the {formatMoney(planCalc.owed, currency)} you owe. Check the amounts.</>
                  ) : (
                    <>
                      Of the {formatMoney(planCalc.owed, currency)} you owe, <strong>{formatMoney(planCalc.toCome, currency)}</strong> isn&apos;t billed yet.
                      So your latest statement should be about <strong>{formatMoney(planCalc.statement, currency)}</strong>. If it says something
                      different, adjust the numbers above.
                    </>
                  )}
                </p>
              )}
            </>
          )}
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
