import Link from "next/link";
import { CalendarClock, ChevronRight } from "lucide-react";
import { loadContext } from "@/lib/server/context";
import { incomeExpense, listTransactions, spendByCategory } from "@/lib/server/transactions";
import { snapshot } from "@/lib/domain/summary";
import { cardStatements } from "@/lib/server/cards";
import { listRecurring, waitingForConfirmation } from "@/lib/server/recurring";
import { budgetOverview } from "@/lib/server/budgets";
import { datesUntil } from "@/lib/domain/recurring";
import { recurringLabel } from "@/lib/recurring-label";
import { ConfirmOccurrence } from "@/components/plan-widgets";
import { Sparkline } from "@/components/line-chart";
import { netWorthSeries } from "@/lib/server/networth";
import { nextPaymentDate } from "@/lib/domain/loan";
import { fdStatus } from "@/lib/domain/fd";
import { addDays, addMonths, daysBetween, formatDate, monthEnd, monthStart, parts, relativeDays } from "@/lib/domain/dates";
import { formatMoney } from "@/lib/money";
import { Card, EmptyState, LinkButton, Money, Notice, SectionTitle, cn } from "@/components/ui";
import { Term } from "@/components/term";
import { TransactionList } from "@/components/transaction-list";

export const metadata = { title: "Home" };

function greeting(timeZone: string) {
  const hour = Number(new Intl.DateTimeFormat("en", { hour: "numeric", hourCycle: "h23", timeZone }).format(new Date()));
  if (hour < 5) return "Good night";
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export default async function Dashboard() {
  const ctx = await loadContext();
  const base = ctx.settings.baseCurrency;
  const { today, accounts } = ctx;

  if (accounts.length === 0) {
    return (
      <div className="fade-in">
        <h1 className="mb-6 text-2xl font-semibold tracking-tight">{greeting(ctx.settings.timeZone)} 🌿</h1>
        <EmptyState icon="🏦" title="Let's add your accounts">
          Add your bank accounts, cards and cash with today&apos;s balances. Looma takes it from there.
          <div className="mt-4">
            <LinkButton href="/accounts/new?welcome=1">Add your first account</LinkButton>
          </div>
        </EmptyState>
      </div>
    );
  }

  const thisStart = monthStart(today);
  const dayOfMonth = parts(today).d;
  const lastStart = addMonths(thisStart, -1);
  // Compare with the same number of days into last month, so early-month numbers aren't alarming.
  const lastSameDay = [addDays(lastStart, dayOfMonth - 1), monthEnd(lastStart)].sort()[0];

  const horizon = addDays(today, 30);
  const [snap, thisMonth, lastMonth, spend, recent, cards, repeating, waiting, budgets, history] = await Promise.all([
    Promise.resolve(snapshot(accounts)),
    incomeExpense(thisStart, monthEnd(today)),
    incomeExpense(lastStart, lastSameDay),
    spendByCategory(thisStart, monthEnd(today)),
    listTransactions({}, { limit: 6 }),
    Promise.all(accounts.filter((a) => a.type === "credit_card" && a.card).map(async (a) => ({ a, s: await cardStatements(a, today, 0) }))),
    listRecurring(),
    waitingForConfirmation(today),
    budgetOverview(today.slice(0, 7)),
    netWorthSeries(ctx, 6),
  ]);
  const lastMonthEnd = history.length >= 2 ? history.at(-2)!.netWorth : null;
  const worthDelta = lastMonthEnd === null ? null : snap.netWorth - lastMonthEnd;

  // Coming up in the next 30 days: card statement dues (and anything overdue), plus repeating items.
  type Upcoming = { key: string; date: string; href: string; icon: React.ReactNode; urgent: boolean; title: string; sub: string; minor: number; currency: string; income?: boolean };
  const upcoming: Upcoming[] = [];
  for (const { a, s } of cards) {
    const st = s?.cycle.current;
    if (!st || st.remaining <= 0 || st.dueDate > horizon) continue;
    const days = daysBetween(today, st.dueDate);
    const late = days < 0;
    upcoming.push({
      key: `card-${a.id}`,
      date: st.dueDate,
      href: `/accounts/${a.id}`,
      icon: <CalendarClock size={18} />,
      urgent: days <= 3,
      title: a.name,
      sub: late ? `Was due ${relativeDays(st.dueDate, today)}` : days === 0 ? "Due today" : `Due ${relativeDays(st.dueDate, today)}`,
      minor: st.remaining,
      currency: a.currency,
    });
  }
  for (const item of repeating) {
    if (item.paused || !item.nextDate) continue;
    const l = recurringLabel(item, ctx);
    for (const date of datesUntil(item.schedule, item.count, horizon, 5)) {
      if (date < today || (item.mode === "confirm" && date === today)) continue;
      upcoming.push({
        key: `rec-${item.id}-${date}`,
        date,
        href: `/plan/recurring/${item.id}`,
        icon: <span className="text-lg">{l.icon}</span>,
        urgent: false,
        title: l.title,
        sub: `${date === today ? "Today" : relativeDays(date, today)}${item.mode === "confirm" ? " · asks first" : ""}`,
        minor: item.amount,
        currency: l.account?.currency ?? base,
        income: item.kind === "income",
      });
    }
  }
  // Loan payments (unless a repeating item already covers them) and deposits maturing.
  const coveredByRepeat = new Set(repeating.filter((r) => !r.paused && r.kind === "transfer").map((r) => r.toAccountId));
  for (const a of accounts) {
    if (a.loan && a.balance < 0 && !coveredByRepeat.has(a.id)) {
      const date = nextPaymentDate(a.loan, today);
      if (date <= horizon) {
        upcoming.push({
          key: `loan-${a.id}`,
          date,
          href: `/accounts/${a.id}`,
          icon: <span className="text-lg">🏠</span>,
          urgent: daysBetween(today, date) <= 3,
          title: `${a.name} payment`,
          sub: date === today ? "Due today" : `Due ${relativeDays(date, today)}`,
          minor: a.loan.emi,
          currency: a.currency,
        });
      }
    }
    if (a.fd && a.fd.maturityDate <= horizon) {
      const s = fdStatus(a.fd, today);
      upcoming.push({
        key: `fd-${a.id}`,
        date: a.fd.maturityDate < today ? today : a.fd.maturityDate,
        href: `/accounts/${a.id}`,
        icon: <span className="text-lg">🌱</span>,
        urgent: false,
        title: a.name,
        sub: s.matured ? "Matured: choose what to do" : `Matures ${relativeDays(a.fd.maturityDate, today)}`,
        minor: a.balance + (s.maturityValue - a.fd.principal),
        currency: a.currency,
        income: true,
      });
    }
  }
  upcoming.sort((x, y) => x.date.localeCompare(y.date));
  const shownUpcoming = upcoming.slice(0, 8);
  const budgetNudges = budgets.rows.filter((r) => r.status.level !== "calm");

  const spendTotal = spend.reduce((s, r) => s + r.total, 0);
  const topSpend = spend.slice(0, 5);
  const otherSpend = spend.slice(5).reduce((s, r) => s + r.total, 0);
  const maxSpend = Math.max(1, ...topSpend.map((r) => r.total), otherSpend);
  const spendDelta = thisMonth.expense - lastMonth.expense;
  const monthName = formatDate(today, { month: "long" });

  return (
    <div className="fade-in flex flex-col gap-8">
      <header>
        <p className="text-sm text-muted">{formatDate(today, { weekday: "long", day: "numeric", month: "long" })}</p>
        <h1 className="text-2xl font-semibold tracking-tight">{greeting(ctx.settings.timeZone)}</h1>
      </header>

      {ctx.missingRates.length > 0 && (
        <Notice tone="warn">
          We couldn&apos;t find an <Term id="exchange-rate" /> for {ctx.missingRates.join(", ")}, so those accounts aren&apos;t in your totals yet.{" "}
          <Link href="/settings#fx" className="underline">
            Add a rate
          </Link>
        </Notice>
      )}

      {/* Hero: net worth */}
      <Card className="p-6">
        <p className="text-sm text-muted">
          <Term id="net-worth" />
        </p>
        <p className="mt-1 text-4xl font-semibold tracking-tight">
          <Money minor={snap.netWorth} currency={base} tone="plain" />
        </p>
        {worthDelta !== null && worthDelta !== 0 && (
          <p className={cn("mt-1 text-sm", worthDelta > 0 ? "text-positive" : "text-muted")}>
            {worthDelta > 0 ? "↑" : "↓"} {formatMoney(Math.abs(worthDelta), base)} since the end of last month
          </p>
        )}
        <div className="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-sm text-muted">
          <span>
            <Term id="assets">You own</Term> <span className="text-ink">{formatMoney(snap.assets, base)}</span>
          </span>
          <span>
            <Term id="liabilities">You owe</Term> <span className="text-ink">{formatMoney(snap.liabilities, base)}</span>
          </span>
          <Link href="/net-worth" className="tap-area ml-auto flex items-center gap-2 hover:text-ink" aria-label="Net worth over time">
            <Sparkline values={history.map((h) => h.netWorth)} className="h-6 w-24" />
            <ChevronRight size={15} />
          </Link>
        </div>
      </Card>

      {/* Stat tiles */}
      <div className="grid grid-cols-2 gap-3">
        <StatTile
          label={<Term id="cash-available" />}
          value={formatMoney(snap.cashAvailable, base, { compact: Math.abs(snap.cashAvailable) >= 1_000_000_00 })}
          href="/accounts"
        />
        <StatTile
          label={<Term id="card-debt" />}
          value={formatMoney(snap.cardDebt, base, { compact: snap.cardDebt >= 1_000_000_00 })}
          sub={snap.cardDebt === 0 ? "Nothing owed ✨" : undefined}
          href="/accounts"
        />
      </div>

      {waiting.length > 0 && (
        <section>
          <SectionTitle>Waiting for your OK</SectionTitle>
          <Card className="flex flex-col divide-y divide-line p-2">
            {waiting.map((w) => {
              const l = recurringLabel(w, ctx);
              return (
                <ConfirmOccurrence
                  key={w.id}
                  id={w.id}
                  date={w.nextDate!}
                  today={today}
                  title={l.title}
                  subtitle={l.account?.name ?? ""}
                  icon={l.icon}
                  amount={w.amount}
                  currency={l.account?.currency ?? base}
                />
              );
            })}
          </Card>
        </section>
      )}

      {/* Upcoming */}
      <section>
        <SectionTitle
          action={
            <Link href="/plan/forecast" className="text-sm text-muted hover:text-ink">
              Forecast
            </Link>
          }
        >
          Coming up
        </SectionTitle>
        {upcoming.length === 0 ? (
          <p className="px-1 text-sm text-muted">Nothing due in the next 30 days. Enjoy the quiet. 🍃</p>
        ) : (
          <Card className="flex flex-col p-2">
            {shownUpcoming.map((u) => (
              <Link key={u.key} href={u.href} className="flex items-center gap-3 rounded-2xl px-3 py-3 hover:bg-surface-2">
                <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-full", u.urgent ? "bg-warn-soft text-warn" : "bg-surface-2 text-muted")}>
                  {u.icon}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{u.title}</span>
                  <span className={cn("block truncate text-sm", u.date < today ? "text-negative" : "text-muted")}>{u.sub}</span>
                </span>
                <span className="flex shrink-0 flex-col items-end">
                  <Money minor={u.minor} currency={u.currency} tone={u.income ? "positive" : "plain"} className="whitespace-nowrap font-medium" />
                  <span className="text-sm text-muted">{formatDate(u.date)}</span>
                </span>
              </Link>
            ))}
            {upcoming.length > shownUpcoming.length && (
              <Link href="/plan#recurring" className="px-3 py-2 text-sm text-muted hover:text-ink">
                and {upcoming.length - shownUpcoming.length} more
              </Link>
            )}
          </Card>
        )}
      </section>

      {/* This month */}
      <section>
        <SectionTitle
          action={
            <Link href={`/transactions?month=${today.slice(0, 7)}&kind=expense`} className="text-sm text-muted hover:text-ink">
              Details
            </Link>
          }
        >
          {monthName} so far
        </SectionTitle>
        <Card className="flex flex-col gap-5">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className="text-sm text-muted">
                <Term id="expense">Spent</Term>
              </p>
              <p className="whitespace-nowrap text-xl font-semibold tracking-tight tabular-nums sm:text-2xl">{formatMoney(thisMonth.expense, base)}</p>
              {lastMonth.expense > 0 && (
                <p className={cn("mt-0.5 text-xs", spendDelta > 0 ? "text-warn" : "text-positive")}>
                  {spendDelta > 0 ? "↑" : "↓"} {formatMoney(Math.abs(spendDelta), base)} vs same time last month
                </p>
              )}
            </div>
            <div>
              <p className="text-sm text-muted">
                <Term id="income">Came in</Term>
              </p>
              <p className="whitespace-nowrap text-xl font-semibold tracking-tight tabular-nums sm:text-2xl">{formatMoney(thisMonth.income, base)}</p>
            </div>
          </div>

          {topSpend.length > 0 ? (
            <div className="flex flex-col gap-3" role="list" aria-label="Spending by category">
              {topSpend.map((r) => {
                const cat = r.categoryId ? ctx.categoriesById[r.categoryId] : undefined;
                return (
                  <SpendBar
                    key={r.categoryId ?? "none"}
                    href={r.categoryId ? `/transactions?category=${r.categoryId}&month=${today.slice(0, 7)}` : undefined}
                    label={cat ? `${cat.icon} ${cat.name}` : "Uncategorised"}
                    value={r.total}
                    max={maxSpend}
                    share={spendTotal ? Math.round((r.total / spendTotal) * 100) : 0}
                    currency={base}
                  />
                );
              })}
              {otherSpend > 0 && (
                <SpendBar label="Everything else" value={otherSpend} max={maxSpend} share={Math.round((otherSpend / spendTotal) * 100)} currency={base} />
              )}
            </div>
          ) : (
            <p className="text-sm text-muted">No spending logged this month yet.</p>
          )}

          {budgetNudges.length > 0 && (
            <div className="flex flex-col gap-1 border-t border-line pt-4">
              {budgetNudges.map(({ budget, status }) => {
                const cat = ctx.categoriesById[budget.categoryId];
                return (
                  <Link key={budget.id} href="/plan#budgets" className="-mx-1.5 flex items-center justify-between gap-3 rounded-xl px-1.5 py-1 text-sm hover:bg-surface-2">
                    <span className="truncate">
                      {cat ? `${cat.icon} ${cat.name}` : "Budget"} <span className="text-muted">budget</span>
                    </span>
                    <span className={cn("shrink-0", status.level === "over" ? "text-negative" : "text-warn")}>
                      {status.level === "over" ? `${formatMoney(-status.left, base)} over` : `${Math.round(status.percent)}% used`}
                    </span>
                  </Link>
                );
              })}
            </div>
          )}
          {budgets.rows.length > 0 && budgetNudges.length === 0 && (
            <Link href="/plan#budgets" className="border-t border-line pt-4 text-sm text-muted hover:text-ink">
              All {budgets.rows.length} budgets on track 🌿
            </Link>
          )}
        </Card>
      </section>

      {/* Recent */}
      <section>
        <SectionTitle
          action={
            <Link href="/transactions" className="flex items-center text-sm text-muted hover:text-ink">
              All <ChevronRight size={15} />
            </Link>
          }
        >
          Recent
        </SectionTitle>
        {recent.items.length === 0 ? (
          <EmptyState icon="✍️" title="Log your first transaction">
            Tap <strong>+</strong> whenever you spend. A few seconds now saves an evening with a spreadsheet later.
          </EmptyState>
        ) : (
          <Card className="p-2">
            <TransactionList items={recent.items} ctx={{ accounts: ctx.accountsById, categories: ctx.categoriesById, people: ctx.peopleById, today }} />
          </Card>
        )}
      </section>
    </div>
  );
}

function StatTile({ label, value, sub, href }: { label: React.ReactNode; value: string; sub?: string; href: string }) {
  return (
    <Card className="relative p-4">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 whitespace-nowrap text-lg font-semibold tracking-tight tabular-nums sm:text-xl">{value}</p>
      {sub && <p className="text-xs text-muted">{sub}</p>}
      <Link href={href} className="absolute inset-0 rounded-xl2" aria-label="Open accounts" tabIndex={-1} />
    </Card>
  );
}

/** Ranked horizontal bar: one hue, largest first, value printed in text ink. */
function SpendBar({
  label,
  value,
  max,
  share,
  currency,
  href,
}: {
  label: string;
  value: number;
  max: number;
  share: number;
  currency: string;
  href?: string;
}) {
  const exact = formatMoney(value, currency);
  const inner = (
    <>
      <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
        <span className="truncate">{label}</span>
        <span className="shrink-0 tabular-nums">
          {exact} <span className="text-muted">· {share}%</span>
        </span>
      </div>
      <div className="h-2 w-full rounded-full bg-surface-2">
        <div className="h-full rounded-full bg-accent" style={{ width: `${Math.max(2, (value / max) * 100)}%` }} />
      </div>
    </>
  );
  return (
    <div role="listitem" title={`${label}: ${exact} (${share}% of spending)`}>
      {href ? (
        <Link href={href} className="-m-1.5 block rounded-xl p-1.5 hover:bg-surface-2">
          {inner}
        </Link>
      ) : (
        inner
      )}
    </div>
  );
}
