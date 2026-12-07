import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, Pencil } from "lucide-react";
import { loadContext } from "@/lib/server/context";
import { listTransactions } from "@/lib/server/transactions";
import { reconcileAction } from "@/app/actions/accounts";
import { summarizeCard, estimateMonthlyInterest } from "@/lib/domain/card";
import { formatDate, relativeDays } from "@/lib/domain/dates";
import { formatMoney } from "@/lib/money";
import { ACCOUNT_TYPE_LABEL } from "@/lib/domain/types";
import { Card, Dot, EmptyState, LinkButton, Money, Notice, Progress, SectionTitle } from "@/components/ui";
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
  const { items, hasMore } = await listTransactions({ accountId: id }, { limit: 50 * pageNum });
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
            <Stat label={<Term id="due-date">Next due</Term>} value={formatDate(card.nextDue)} sub={relativeDays(card.nextDue, ctx.today)} />
            <Stat label={<Term id="statement-date">Next statement</Term>} value={formatDate(card.nextStatement)} sub={relativeDays(card.nextStatement, ctx.today)} />
            <Stat label={<Term id="available-credit" />} value={formatMoney(card.available, account.currency)} />
            <Stat label={<Term id="credit-limit" />} value={formatMoney(account.card.creditLimit, account.currency)} />
          </div>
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
