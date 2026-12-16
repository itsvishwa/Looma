import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil } from "lucide-react";
import { loadContext } from "@/lib/server/context";
import { listTransactions } from "@/lib/server/transactions";
import { cardStatements } from "@/lib/server/cards";
import { reconcileAction } from "@/app/actions/accounts";
import { summarizeCard, estimateMonthlyInterest } from "@/lib/domain/card";
import { addDays, formatDate, relativeDays } from "@/lib/domain/dates";
import { planStatus, unbilledInstallments } from "@/lib/domain/installments";
import { formatMoney } from "@/lib/money";
import { ACCOUNT_TYPE_LABEL } from "@/lib/domain/types";
import { Card, Dot, EmptyState, LinkButton, Money, Notice, Progress, SectionTitle, cn, BackLink } from "@/components/ui";
import type { Statement } from "@/lib/domain/statement";
import { amortization, nextPaymentDate, remainingInterest } from "@/lib/domain/loan";
import { fdStatus } from "@/lib/domain/fd";
import { loanInterestPaid } from "@/lib/server/transactions";
import { PrepayCalculator } from "./loan-widgets";
import { MaturedActions } from "./fd-widgets";
import { AddPlanForm, PlanActions } from "./installment-widgets";
import type { AccountWithBalance, InstallmentPlan } from "@/lib/domain/types";
import { Term } from "@/components/term";
import { TransactionList } from "@/components/transaction-list";
import { ReconcileForm } from "@/components/reconcile-form";

export default async function AccountPage({ params, searchParams }: PageProps<"/accounts/[id]">) {
  const { id } = await params;
  const { page } = await searchParams;
  const ctx = await loadContext();
  const account = ctx.accountsById[id];
  if (!account) notFound();

  const pageNum = Math.max(1, Number(page) || 1);
  const [{ items, hasMore }, statements, interestPaid] = await Promise.all([
    listTransactions({ accountId: id }, { limit: 50 * pageNum }),
    cardStatements(account, ctx.today),
    account.type === "loan" ? loanInterestPaid(id) : Promise.resolve(0),
  ]);
  const isLoan = account.type === "loan";
  const owed = Math.max(0, -account.balance);
  const card = account.card ? summarizeCard(account.balance, account.card, ctx.today) : null;
  // Owed on installment plans but not billed yet: no interest on that part if each bill is paid.
  const onPlans = account.card ? unbilledInstallments(account.card, ctx.today) : 0;
  const base = ctx.settings.baseCurrency;
  const reconcile = reconcileAction.bind(null, id);

  return (
    <div className="fade-in">
      <div className="mb-4 flex items-center justify-between">
        <BackLink href="/accounts" inRow>Accounts</BackLink>
        <LinkButton href={`/accounts/${id}/edit`} variant="ghost" className="h-9 px-3 text-sm">
          <Pencil size={15} /> Edit
        </LinkButton>
      </div>

      <header className="mb-6">
        <div className="flex items-center gap-2 text-sm text-muted">
          <Dot color={account.color} />
          {ACCOUNT_TYPE_LABEL[account.type]}
          {account.institution && <> · {account.institution}</>}
          {account.archived && <> · Archived</>}
        </div>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">{account.name}</h1>
        <div className="mt-4">
          <p className="text-sm text-muted">
            {card || isLoan ? <Term id={isLoan ? "outstanding" : "balance"}>You owe</Term> : <Term id="balance" />}
          </p>
          <p className="text-4xl font-semibold tracking-tight">
            <Money minor={card ? card.owed : isLoan ? owed : account.balance} currency={account.currency} tone="plain" />
          </p>
          {account.currency !== base && (
            <p className="mt-1 text-sm text-muted">
              ≈ <Money minor={card || isLoan ? -account.balanceBase : account.balanceBase} currency={base} tone="plain" /> in {base}
            </p>
          )}
          {card && account.balance > 0 && (
            <p className="mt-1 text-sm text-positive">You have {formatMoney(account.balance, account.currency)} in credit on this card.</p>
          )}
        </div>
      </header>

      {card && account.card && (
        <Card className="mb-6 flex flex-col gap-5">
          <div>
            <div className="mb-2 flex items-baseline justify-between text-sm">
              <Term
                id="utilization"
                example={`You owe ${formatMoney(card.owed, account.currency)} on a ${formatMoney(account.card.creditLimit, account.currency)} limit, so ${card.utilization}% is used.`}
              />
              <span className="font-medium">{card.utilization}%</span>
            </div>
            <Progress value={card.utilization} tone={card.utilizationLevel} />
            <p className="mt-2 text-xs text-muted">
              {card.utilizationLevel === "calm"
                ? "Nicely under 30%. 👍"
                : card.utilizationLevel === "watch"
                  ? "Above 30%. Paying it down a little helps your credit score."
                  : "Most of the limit is in use. Try to pay down before using it more."}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
            <Stat
              label={<Term id="statement-date">Next statement</Term>}
              value={formatDate(statements?.cycle.nextStatementDate ?? card.nextStatement)}
              sub={relativeDays(statements?.cycle.nextStatementDate ?? card.nextStatement, ctx.today)}
            />
            <Stat label={<Term id="unbilled" />} value={formatMoney(statements?.cycle.unbilled ?? 0, account.currency)} sub="on the next bill" />
            <Stat label={<Term id="available-credit" />} value={formatMoney(card.available, account.currency)} />
            <Stat label={<Term id="credit-limit" />} value={formatMoney(account.card.creditLimit, account.currency)} />
          </div>
          {statements && <StatementPanel s={statements.cycle.current} currency={account.currency} today={ctx.today} />}
          {account.card.apr && card.owed - onPlans > 0 ? (
            <Notice tone="warn">
              If this isn&apos;t paid in full by the due date, the{" "}
              <Term id="estimated-interest">interest</Term> would be roughly{" "}
              <strong>{formatMoney(estimateMonthlyInterest(card.owed - onPlans, account.card.apr), account.currency)}</strong> a month at {account.card.apr}%{" "}
              <Term id="apr">APR</Term>.
            </Notice>
          ) : null}
          {card.owed > 0 && (
            <LinkButton href={`/add?kind=transfer&to=${id}`} variant="soft" className="self-start">
              Record a card payment
            </LinkButton>
          )}
        </Card>
      )}

      {card && account.card && (
        <InstallmentsPanel
          accountId={id}
          plans={account.card.installments ?? []}
          statementDay={account.card.statementDay}
          currency={account.currency}
          today={ctx.today}
          trackedSince={account.openingDate}
        />
      )}

      {account.loan && <LoanPanel account={account} interestPaid={interestPaid} today={ctx.today} payFrom={account.loan.payFromAccountId} />}
      {account.fd && (
        <FdPanel
          account={account}
          today={ctx.today}
          payoutOptions={ctx.accounts.filter((a) => (a.type === "bank" || a.type === "cash") && a.id !== id).map((a) => ({ id: a.id, name: a.name }))}
        />
      )}

      {statements && statements.history.some((h) => h.balance > 0) && (
        <section className="mb-6">
          <SectionTitle>Past statements</SectionTitle>
          <Card className="p-2">
            <ul className="divide-y divide-line">
              {statements.history.map((h) => (
                <li key={h.date} className="flex items-center gap-3 px-3 py-3 text-sm">
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{formatDate(h.date, { day: "numeric", month: "short", year: "numeric" })}</span>
                    <span className="block text-muted">Due {formatDate(h.dueDate)}</span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end">
                    <span className="tabular-nums">{formatMoney(h.balance, account.currency)}</span>
                    <StatusText s={h} currency={account.currency} />
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        </section>
      )}

      {!account.archived && (
        <div className="mb-8">
          <ReconcileForm action={reconcile} isCard={Boolean(card) || isLoan} />
        </div>
      )}

      <SectionTitle
        action={
          <LinkButton href={`/add?account=${id}`} variant="ghost" className="h-8 px-3 text-sm">
            + Add
          </LinkButton>
        }
      >
        Activity
      </SectionTitle>
      {items.length === 0 ? (
        <EmptyState icon="🌱" title="Nothing here yet">
          Balance since {formatDate(account.openingDate, { day: "numeric", month: "short", year: "numeric" })}:{" "}
          {formatMoney(account.openingBalance, account.currency)}
        </EmptyState>
      ) : (
        <Card className="p-2">
          <TransactionList items={items} ctx={{ accounts: ctx.accountsById, categories: ctx.categoriesById, people: ctx.peopleById, today: ctx.today, perspective: id }} />
          {hasMore && (
            <div className="p-3 text-center">
              <Link href={`/accounts/${id}?page=${pageNum + 1}`} scroll={false} className="tap-area text-sm text-accent hover:underline">
                Show more
              </Link>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}

function Stat({ label, value, sub }: { label: React.ReactNode; value: string; sub?: string }) {
  return (
    <div>
      <div className="text-xs text-muted">{label}</div>
      <div className="mt-0.5 font-medium">{value}</div>
      {sub && <div className="text-xs text-muted">{sub}</div>}
    </div>
  );
}

const STATUS_LABEL: Record<Statement["status"], string> = {
  nothing: "Nothing to pay",
  paid: "Paid ✓",
  due: "To pay",
  overdue: "Not paid by the due date",
  "partly-paid-late": "Only partly paid by the due date",
};

function StatusText({ s, currency }: { s: Statement; currency: string }) {
  const late = s.status === "overdue" || s.status === "partly-paid-late";
  return (
    <span className={cn("text-xs", late ? "text-negative" : s.status === "paid" ? "text-positive" : "text-muted")}>
      {STATUS_LABEL[s.status]}
      {s.status === "due" && ` · ${formatMoney(s.remaining, currency)} left`}
      {s.status === "partly-paid-late" && ` · ${formatMoney(s.remaining, currency)} unpaid`}
    </span>
  );
}

/** The latest bill: what it said, what's been paid, and what's left by the due date. */
function StatementPanel({ s, currency, today }: { s: Statement; currency: string; today: string }) {
  if (s.balance === 0) {
    return (
      <p className="rounded-2xl bg-surface-2 px-4 py-3 text-sm text-muted">
        Your last statement on {formatDate(s.date)} had nothing to pay. 🍃
      </p>
    );
  }
  const late = s.status === "overdue" || s.status === "partly-paid-late";
  const pct = Math.min(100, Math.round((s.paid / s.balance) * 100));
  return (
    <div className={cn("flex flex-col gap-3 rounded-2xl p-4", late ? "bg-rose-soft" : "bg-surface-2")}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="text-sm">
          <Term id="statement-balance">Last statement</Term> <span className="text-muted">({formatDate(s.date)})</span>
        </p>
        <p className="font-semibold tabular-nums">{formatMoney(s.balance, currency)}</p>
      </div>
      <Progress value={pct} tone="calm" />
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm">
        <span className="text-muted">Paid {formatMoney(s.paid, currency)}</span>
        {s.status === "paid" ? (
          <span className="text-positive">Paid in full ✓</span>
        ) : (
          <span className={late ? "text-negative" : ""}>
            <strong className="tabular-nums">{formatMoney(s.remaining, currency)}</strong> {late ? "was due" : "left to pay by"} {formatDate(s.dueDate)}
            {!late && <span className="text-muted"> ({relativeDays(s.dueDate, today)})</span>}
          </span>
        )}
      </div>
      {s.minimum !== undefined && s.status !== "paid" && (
        <p className="text-xs text-muted">
          <Term id="minimum-due" />: {formatMoney(s.minimum, currency)}
          {s.minimumRemaining !== undefined && s.minimumRemaining > 0 && s.paid > 0 && ` (${formatMoney(s.minimumRemaining, currency)} still to reach it)`}
          {s.minimumRemaining === 0 && " · covered"}. Paying the full statement avoids interest.
        </p>
      )}
      {late && <p className="text-xs text-negative">If you paid it from an account Looma doesn&apos;t track, record the payment so this clears.</p>}
    </div>
  );
}

function LoanPanel({ account, interestPaid, today, payFrom }: { account: AccountWithBalance; interestPaid: number; today: string; payFrom?: string }) {
  const loan = account.loan!;
  const cur = account.currency;
  const outstanding = Math.max(0, -account.balance);
  if (outstanding === 0) {
    return (
      <Card className="mb-6 text-center">
        <p className="text-lg font-semibold">Paid off 🎉</p>
        <p className="mt-1 text-sm text-muted">You paid {formatMoney(interestPaid, cur)} in interest along the way. Archive it from Edit when you&apos;re ready.</p>
      </Card>
    );
  }
  const next = nextPaymentDate(loan, today);
  const rows = amortization(outstanding, loan, loan.emi, next);
  const paidShare = Math.max(0, Math.min(100, (1 - outstanding / loan.principal) * 100));
  const paidOff = Math.round(paidShare);
  const paidLabel = paidShare > 0 && paidShare < 1 ? "<1%" : `${paidOff}%`;
  const stuck = rows.length > 0 && rows.at(-1)!.balance > 0;
  return (
    <>
      <Card className="mb-6 flex flex-col gap-5">
        <div>
          <div className="mb-2 flex items-baseline justify-between text-sm">
            <span>
              {formatMoney(Math.max(0, loan.principal - outstanding), cur)} paid off{" "}
              <span className="text-muted">of {formatMoney(loan.principal, cur)}</span>
            </span>
            <span className="font-medium">{paidLabel}</span>
          </div>
          <Progress value={paidShare} tone="calm" />
        </div>
        <div className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
          <Stat label={<Term id="emi">Monthly payment</Term>} value={formatMoney(loan.emi, cur)} />
          <Stat label="Next payment" value={formatDate(next)} sub={relativeDays(next, today)} />
          <Stat
            label="Paid off by"
            value={rows.length && !stuck ? formatDate(rows.at(-1)!.date, { month: "short", year: "numeric" }) : "—"}
            sub={rows.length && !stuck ? `${rows.length} payments left` : undefined}
          />
          <Stat label={<Term id="interest">Interest rate</Term>} value={`${loan.annualRate}%`} sub={loan.rateType === "flat" ? "flat" : "reducing"} />
        </div>
        <div className="grid grid-cols-2 gap-4 rounded-2xl bg-surface-2 p-4 text-sm">
          <Stat label="Interest paid so far" value={formatMoney(interestPaid, cur)} sub="as logged in Looma" />
          <Stat label="Interest still to pay" value={formatMoney(remainingInterest(outstanding, loan, loan.emi, next), cur)} sub="if you keep paying the same" />
        </div>
        {stuck && (
          <Notice tone="warn">The monthly payment barely covers the interest, so at this rate the loan wouldn&apos;t end. Check the payment amount in Edit.</Notice>
        )}
        <LinkButton href={`/add?kind=transfer&to=${account.id}${payFrom ? `&account=${payFrom}` : ""}`} variant="soft" className="self-start">
          Record a payment
        </LinkButton>
        <p className="-mt-3 text-xs text-muted">Looma splits each payment: the interest counts as an expense, the rest pays the loan down.</p>
      </Card>

      <section className="mb-6">
        <SectionTitle>
          <Term id="prepayment">Pay it off sooner</Term>
        </SectionTitle>
        <Card>
          <PrepayCalculator outstanding={outstanding} loan={loan} nextDate={next} currency={cur} />
        </Card>
      </section>

      <section className="mb-6">
        <SectionTitle>
          <Term id="amortization">Payment plan</Term>
        </SectionTitle>
        <Card className="p-2">
          <details>
            <summary className="cursor-pointer rounded-2xl px-3 py-3 text-sm hover:bg-surface-2">
              See all {rows.length} remaining payments
            </summary>
            <div className="overflow-x-auto">
              <table className="w-full text-sm tabular-nums">
                <thead className="text-left text-xs text-muted">
                  <tr>
                    <th className="px-3 py-2 font-medium">Date</th>
                    <th className="px-3 py-2 text-right font-medium">Payment</th>
                    <th className="px-3 py-2 text-right font-medium">Interest</th>
                    <th className="px-3 py-2 text-right font-medium">Pays down</th>
                    <th className="px-3 py-2 text-right font-medium">Left after</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {rows.map((r) => (
                    <tr key={r.n}>
                      <td className="whitespace-nowrap px-3 py-2">{formatDate(r.date, { month: "short", year: "numeric" })}</td>
                      <td className="px-3 py-2 text-right">{formatMoney(r.payment, cur)}</td>
                      <td className="px-3 py-2 text-right text-muted">{formatMoney(r.interest, cur)}</td>
                      <td className="px-3 py-2 text-right">{formatMoney(r.principal, cur)}</td>
                      <td className="px-3 py-2 text-right text-muted">{formatMoney(r.balance, cur)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </Card>
      </section>
    </>
  );
}

function FdPanel({ account, today, payoutOptions }: { account: AccountWithBalance; today: string; payoutOptions: Array<{ id: string; name: string }> }) {
  const fd = account.fd!;
  const cur = account.currency;
  const s = fdStatus(fd, today);
  // Closed: the deposit has been paid out (archived with nothing left in it).
  const closed = account.archived && account.balance === 0;
  return (
    <Card className="mb-6 flex flex-col gap-5">
      <div>
        <div className="mb-2 flex items-baseline justify-between text-sm">
          <span>
            {formatDate(fd.startDate, { day: "numeric", month: "short", year: "numeric" })} → {formatDate(fd.maturityDate, { day: "numeric", month: "short", year: "numeric" })}
          </span>
          <span className="text-muted">{closed ? "Closed" : s.matured ? "Matured" : `${s.daysLeft} days left`}</span>
        </div>
        <Progress value={s.progress} tone="calm" />
      </div>
      <div className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
        {closed ? (
          <>
            <Stat label="Deposited" value={formatMoney(fd.principal, cur)} />
            <Stat label="Interest earned" value={formatMoney(s.maturityValue - fd.principal, cur)} />
            <Stat label="Paid out" value={formatMoney(s.maturityValue, cur)} />
          </>
        ) : (
          <>
            <Stat label={<Term id="accrued-interest">Interest so far</Term>} value={formatMoney(s.accrued, cur)} />
            <Stat label="Worth today" value={formatMoney(s.valueToday, cur)} />
            <Stat label={<Term id="maturity">At maturity</Term>} value={formatMoney(s.maturityValue, cur)} />
          </>
        )}
        <Stat
          label={<Term id="compounding">Rate</Term>}
          value={`${fd.annualRate}%`}
          sub={fd.compounding === "maturity" ? "paid at the end" : `added ${fd.compounding}`}
        />
      </div>
      {closed ? (
        <p className="text-xs text-muted">
          This deposit matured on {formatDate(fd.maturityDate, { day: "numeric", month: "long", year: "numeric" })} and was paid out. It&apos;s kept here for your records.
        </p>
      ) : s.matured ? (
        <>
          <Notice>
            It matured on {formatDate(fd.maturityDate, { day: "numeric", month: "long" })}
            {fd.autoRenew ? " and is set to renew automatically. If the bank renewed it, choose Renew." : ". What happened to the money?"}
          </Notice>
          <MaturedActions id={account.id} payoutAccountId={fd.payoutAccountId} accounts={payoutOptions} rate={fd.annualRate} />
        </>
      ) : (
        <p className="text-xs text-muted">
          Interest is shown as it builds up, and added to the balance when the deposit matures.
          {fd.autoRenew ? " It renews automatically." : ""}
        </p>
      )}
    </Card>
  );
}

/** Purchases being paid off a month at a time on this card. */
function InstallmentsPanel({
  accountId,
  plans,
  statementDay,
  currency,
  today,
  trackedSince,
}: {
  accountId: string;
  plans: InstallmentPlan[];
  statementDay: number;
  currency: string;
  today: string;
  trackedSince: string;
}) {
  const rows = plans.map((p) => ({ p, s: planStatus(p, statementDay, today) })).filter(({ p, s }) => !s.done || !p.closedOn || p.closedOn >= addDays(today, -60));
  const active = rows.filter((r) => !r.s.done);
  const toCome = active.reduce((sum, r) => sum + r.s.unbilled, 0);
  return (
    <section className="mb-8">
      <SectionTitle>
        <Term id="installment-plan">Installment plans</Term>
      </SectionTitle>
      <Card className="flex flex-col gap-4">
        {rows.length === 0 ? (
          <p className="text-sm text-muted">
            Bought something on this card to pay off monthly? Add it here, so each statement only counts that month&apos;s installment.
          </p>
        ) : (
          <>
            {active.length > 0 && (
              <p className="text-sm text-muted">
                <strong className="text-ink">{formatMoney(toCome, currency)}</strong> of what you owe isn&apos;t billed yet. It&apos;s added to your statements a month at a time.
              </p>
            )}
            <ul className="flex flex-col divide-y divide-line">
              {rows.map(({ p, s }) => (
                <li key={p.id} className="flex flex-col gap-2 py-3 first:pt-0">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 truncate font-medium">{p.name}</span>
                    <span className="shrink-0 text-sm tabular-nums">
                      {s.done ? (
                        <span className="text-positive">{p.closedOn ? "Settled ✓" : "Paid off ✓"}</span>
                      ) : (
                        <>
                          {formatMoney(s.next!.amount, currency)} <span className="text-muted">a month</span>
                        </>
                      )}
                    </span>
                  </div>
                  <Progress value={(s.billed / p.months) * 100} tone="calm" />
                  <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-muted">
                    <span>
                      {s.done
                        ? `${p.months} installments`
                        : `${s.billed} of ${p.months} billed · ${formatMoney(s.unbilled, currency)} still to come · next on the ${formatDate(s.next!.date)} statement`}
                    </span>
                    {!s.done && <PlanActions accountId={accountId} planId={p.id} name={p.name} />}
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
        <AddPlanForm accountId={accountId} currency={currency} today={today} trackedSince={trackedSince} />
      </Card>
    </section>
  );
}
