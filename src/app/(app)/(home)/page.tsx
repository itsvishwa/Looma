import Link from "next/link";
import { CalendarClock, ChevronRight } from "lucide-react";
import { loadContext } from "@/lib/server/context";
import { incomeExpense, listTransactions, spendByCategory } from "@/lib/server/transactions";
import { snapshot } from "@/lib/domain/summary";
import { summarizeCard } from "@/lib/domain/card";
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

  const [snap, thisMonth, lastMonth, spend, recent] = await Promise.all([
    Promise.resolve(snapshot(accounts)),
    incomeExpense(thisStart, monthEnd(today)),
    incomeExpense(lastStart, lastSameDay),
    spendByCategory(thisStart, monthEnd(today)),
    listTransactions({}, { limit: 6 }),
  ]);

  // Upcoming in the next 30 days (phase 1: card dues).
  const upcoming = accounts
    .filter((a) => a.type === "credit_card" && a.card)
    .map((a) => ({ a, s: summarizeCard(a.balance, a.card!, today) }))
    .filter(({ s }) => s.owed > 0 && daysBetween(today, s.nextDue) <= 30)
    .sort((x, y) => x.s.nextDue.localeCompare(y.s.nextDue));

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
        <div className="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-sm text-muted">
          <span>
            <Term id="assets">You own</Term> <span className="text-ink">{formatMoney(snap.assets, base)}</span>
          </span>
          <span>
            <Term id="liabilities">You owe</Term> <span className="text-ink">{formatMoney(snap.liabilities, base)}</span>
          </span>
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

      {/* Upcoming */}
      <section>
        <SectionTitle>Coming up</SectionTitle>
        {upcoming.length === 0 ? (
          <p className="px-1 text-sm text-muted">Nothing due in the next 30 days. Enjoy the quiet. 🍃</p>
        ) : (
          <Card className="flex flex-col p-2">
            {upcoming.map(({ a, s }) => {
              const days = daysBetween(today, s.nextDue);
              return (
                <Link key={a.id} href={`/accounts/${a.id}`} className="flex items-center gap-3 rounded-2xl px-3 py-3 hover:bg-surface-2">
                  <span
                    className={cn(
                      "flex size-10 shrink-0 items-center justify-center rounded-full",
                      days <= 3 ? "bg-warn-soft text-warn" : "bg-surface-2 text-muted",
                    )}
                  >
                    <CalendarClock size={18} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{a.name}</span>
                    <span className="block truncate text-sm text-muted">
                      {days === 0 ? "Due today" : `Due ${relativeDays(s.nextDue, today)}`}
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end">
                    <Money minor={s.owed} currency={a.currency} tone="plain" className="whitespace-nowrap font-medium" />
                    <span className="text-sm text-muted">{formatDate(s.nextDue)}</span>
                  </span>
                </Link>
              );
            })}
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
              <p className="text-2xl font-semibold tracking-tight">{formatMoney(thisMonth.expense, base)}</p>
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
              <p className="text-2xl font-semibold tracking-tight">{formatMoney(thisMonth.income, base)}</p>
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
            <TransactionList items={recent.items} ctx={{ accounts: ctx.accountsById, categories: ctx.categoriesById, today }} />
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
