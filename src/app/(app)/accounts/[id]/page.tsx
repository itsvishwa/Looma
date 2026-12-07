import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, Pencil } from "lucide-react";
import { loadContext } from "@/lib/server/context";
import { listTransactions } from "@/lib/server/transactions";
import { cardStatements } from "@/lib/server/cards";
import { reconcileAction } from "@/app/actions/accounts";
import { summarizeCard, estimateMonthlyInterest } from "@/lib/domain/card";
import { formatDate, relativeDays } from "@/lib/domain/dates";
import { formatMoney } from "@/lib/money";
import { ACCOUNT_TYPE_LABEL } from "@/lib/domain/types";
import { Card, Dot, EmptyState, LinkButton, Money, Notice, Progress, SectionTitle, cn } from "@/components/ui";
import type { Statement } from "@/lib/domain/statement";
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
  const [{ items, hasMore }, statements] = await Promise.all([
    listTransactions({ accountId: id }, { limit: 50 * pageNum }),
    cardStatements(account, ctx.today),
  ]);
  const card = account.card ? summarizeCard(account.balance, account.card, ctx.today) : null;
  const base = ctx.settings.baseCurrency;
  const reconcile = reconcileAction.bind(null, id);

  return (
    <div className="fade-in">
      <div className="mb-4 flex items-center justify-between">
        <Link href="/accounts" className="-ml-2 flex items-center gap-1 rounded-full px-2 py-1 text-sm text-muted hover:text-ink">
          <ChevronLeft size={16} /> Accounts
        </Link>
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
            {card ? <Term id="balance">You owe</Term> : <Term id="balance" />}
          </p>
          <p className="text-4xl font-semibold tracking-tight">
            <Money minor={card ? card.owed : account.balance} currency={account.currency} tone="plain" />
          </p>
          {account.currency !== base && (
            <p className="mt-1 text-sm text-muted">
              ≈ <Money minor={card ? -account.balanceBase : account.balanceBase} currency={base} tone="plain" /> in {base}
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
          {account.card.apr && card.owed > 0 ? (
            <Notice tone="warn">
              If this isn&apos;t paid in full by the due date, the{" "}
              <Term id="estimated-interest">interest</Term> would be roughly{" "}
              <strong>{formatMoney(estimateMonthlyInterest(card.owed, account.card.apr), account.currency)}</strong> a month at {account.card.apr}%{" "}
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

      <div className="mb-8">
        <ReconcileForm action={reconcile} isCard={Boolean(card)} />
      </div>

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
          <TransactionList items={items} ctx={{ accounts: ctx.accountsById, categories: ctx.categoriesById, today: ctx.today, perspective: id }} />
          {hasMore && (
            <div className="p-3 text-center">
              <Link href={`/accounts/${id}?page=${pageNum + 1}`} scroll={false} className="text-sm text-accent hover:underline">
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
    <div className={cn("flex flex-col gap-3 rounded-2xl p-4", late ? "bg-negative/10" : "bg-surface-2")}>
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
