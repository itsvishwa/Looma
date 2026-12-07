import Link from "next/link";
import { ChevronLeft, ChevronRight, LineChart, Pause, Plus, Repeat } from "lucide-react";
import { loadContext } from "@/lib/server/context";
import { budgetOverview } from "@/lib/server/budgets";
import { listRecurring, waitingForConfirmation } from "@/lib/server/recurring";
import { describeSchedule } from "@/lib/domain/recurring";
import { monthProgress, shiftMonth } from "@/lib/domain/budget";
import { formatDate, friendlyDate } from "@/lib/domain/dates";
import { formatMoney } from "@/lib/money";
import { recurringLabel } from "@/lib/recurring-label";
import { Card, EmptyState, LinkButton, Money, PageHeader, Progress, SectionTitle, cn } from "@/components/ui";
import { Term } from "@/components/term";
import { BudgetForm, BudgetRowView, ConfirmOccurrence, GoalAddMoney } from "@/components/plan-widgets";
import { listGoals } from "@/lib/server/goals";
import { goalProgress } from "@/lib/domain/goals";
import { goalSaved } from "@/lib/goal-accounts";

export const metadata = { title: "Plan" };

export default async function PlanPage({ searchParams }: PageProps<"/plan">) {
  const ctx = await loadContext();
  const { today } = ctx;
  const base = ctx.settings.baseCurrency;
  const thisMonth = today.slice(0, 7);
  const sp = await searchParams;
  const month = typeof sp.month === "string" && /^\d{4}-\d{2}$/.test(sp.month) ? sp.month : thisMonth;
  const isCurrent = month === thisMonth;

  const [{ rows, unbudgeted }, items, waiting, goals] = await Promise.all([budgetOverview(month), listRecurring(), waitingForConfirmation(today), listGoals()]);
  const budgeted = new Set(rows.map((r) => r.budget.categoryId));
  const free = ctx.categories.filter((c) => c.kind === "expense" && !budgeted.has(c.id));
  const totals = rows.reduce(
    (t, r) => ({ available: t.available + Math.max(0, r.status.available), spent: t.spent + r.status.spent }),
    { available: 0, spent: 0 },
  );
  const totalPct = totals.available > 0 ? (totals.spent / totals.available) * 100 : 0;
  const pace = monthProgress(today);
  const monthLabel = formatDate(`${month}-01`, { month: "long", year: "numeric" });

  return (
    <div className="fade-in flex flex-col gap-8">
      <PageHeader
        title="Plan"
        subtitle="Budgets, goals, and the things that repeat."
        action={
          <LinkButton href="/plan/forecast" variant="ghost" className="h-9 shrink-0 px-3 text-sm">
            <LineChart size={15} /> Forecast
          </LinkButton>
        }
      />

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

      <section id="budgets">
        <SectionTitle
          action={
            <div className="flex items-center gap-1 text-sm">
              <Link href={`/plan?month=${shiftMonth(month, -1)}`} aria-label="Previous month" className="rounded-full p-1.5 text-muted hover:bg-surface hover:text-ink" scroll={false}>
                <ChevronLeft size={16} />
              </Link>
              <span className="min-w-28 text-center text-muted">{monthLabel}</span>
              <Link
                href={`/plan?month=${shiftMonth(month, 1)}`}
                aria-label="Next month"
                className={cn("rounded-full p-1.5 text-muted hover:bg-surface hover:text-ink", month >= thisMonth && "pointer-events-none opacity-30")}
                scroll={false}
              >
                <ChevronRight size={16} />
              </Link>
            </div>
          }
        >
          <Term id="budget">Budgets</Term>
        </SectionTitle>

        {rows.length > 0 && (
          <Card className="mb-3 flex flex-col gap-3">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <p>
                <span className="text-2xl font-semibold tracking-tight">{formatMoney(totals.spent, base)}</span>{" "}
                <span className="text-muted">spent of {formatMoney(totals.available, base)}</span>
              </p>
              <p className="text-sm text-muted">
                {totals.available - totals.spent >= 0
                  ? `${formatMoney(totals.available - totals.spent, base)} left`
                  : `${formatMoney(totals.spent - totals.available, base)} over`}
              </p>
            </div>
            <Progress value={totalPct} tone={totalPct >= 100 ? "high" : totalPct >= 80 ? "watch" : "calm"} />
            {isCurrent && (
              <p className="text-xs text-muted">
                {pace}% of the month has passed
                {totalPct <= pace + 5 ? ", and you're on pace. 🌿" : ". Spending is running a little ahead."}
              </p>
            )}
          </Card>
        )}

        <Card className="flex flex-col gap-1 p-2">
          {rows.length === 0 && (
            <p className="px-3 pb-1 pt-3 text-sm text-muted">
              A budget is a monthly limit you choose for a category. Looma shows how it&apos;s going and nudges you gently at 80%.
            </p>
          )}
          {rows.map(({ budget, status }) => (
            <BudgetRowView
              key={budget.id}
              id={budget.id}
              category={ctx.categoriesById[budget.categoryId]}
              amount={budget.amount}
              rollover={budget.rollover}
              baseCurrency={base}
              editable={isCurrent}
              {...status}
            />
          ))}
          {isCurrent && free.length > 0 && (
            <div className={cn(rows.length > 0 && "mt-1 border-t border-line pt-2")}>
              <BudgetForm categories={free} baseCurrency={base} />
            </div>
          )}
          {unbudgeted > 0 && rows.length > 0 && (
            <p className="px-3 pb-2 pt-2 text-xs text-muted">
              Plus {formatMoney(unbudgeted, base)} spent in categories without a budget.
            </p>
          )}
        </Card>
        {rows.some((r) => r.budget.rollover) && (
          <p className="mt-2 px-1 text-xs text-muted">
            <Term id="rollover" />: leftover money carries into the next month, and overspending comes out of it.
          </p>
        )}
      </section>

      <section id="goals">
        <SectionTitle
          action={
            <LinkButton href="/plan/goals/new" variant="ghost" className="h-8 px-3 text-sm">
              <Plus size={15} /> New
            </LinkButton>
          }
        >
          <Term id="goal">Goals</Term>
        </SectionTitle>
        {goals.length === 0 ? (
          <EmptyState icon="🎯" title="No goals yet">
            An emergency fund, a trip, a new laptop. Set a target and a date, and Looma shows how much to put aside each month.
            <div className="mt-4">
              <LinkButton href="/plan/goals/new">Set a goal</LinkButton>
            </div>
          </EmptyState>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {goals.map((g) => {
              const p = goalProgress(g, goalSaved(g, ctx.accountsById), today);
              return (
                <Card key={g.id} className="flex flex-col gap-3">
                  <Link href={`/plan/goals/${g.id}`} className="-m-2 flex items-start gap-3 rounded-2xl p-2 hover:bg-surface-2">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent-soft text-lg">{g.icon}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{g.name}</span>
                      <span className="block text-sm text-muted">
                        {formatMoney(p.saved, base)} of {formatMoney(g.target, base)}
                      </span>
                    </span>
                    <span className="shrink-0 text-sm font-medium">{Math.floor(p.percent)}%</span>
                  </Link>
                  <Progress value={p.percent} tone="calm" />
                  <p className={cn("text-xs", p.status === "late" ? "text-warn" : "text-muted")}>
                    {p.status === "done"
                      ? "Reached! 🎉"
                      : p.status === "late"
                        ? `The date has passed, with ${formatMoney(p.remaining, base)} to go. Pick a new date?`
                        : p.perMonth !== undefined
                          ? `Save ${formatMoney(p.perMonth, base)} a month to reach it by ${formatDate(g.targetDate!, { month: "short", year: "numeric" })}.`
                          : `${formatMoney(p.remaining, base)} to go.`}
                  </p>
                  {g.accountIds.length === 0 && p.status !== "done" && <GoalAddMoney id={g.id} baseCurrency={base} />}
                  {g.accountIds.length > 0 && (
                    <p className="text-xs text-muted">Counting {g.accountIds.map((id) => ctx.accountsById[id]?.name).filter(Boolean).join(", ")}</p>
                  )}
                </Card>
              );
            })}
          </div>
        )}
      </section>

      <section id="recurring">
        <SectionTitle
          action={
            <LinkButton href="/plan/recurring/new" variant="ghost" className="h-8 px-3 text-sm">
              <Plus size={15} /> New
            </LinkButton>
          }
        >
          <Term id="recurring">Repeating</Term>
        </SectionTitle>
        {items.length === 0 ? (
          <EmptyState icon="🔁" title="Nothing repeats yet">
            Add your salary, rent and subscriptions once, and Looma adds them for you on the day. For bills that change, it asks first.
            <div className="mt-4">
              <LinkButton href="/plan/recurring/new">Add a repeating item</LinkButton>
            </div>
          </EmptyState>
        ) : (
          <Card className="flex flex-col p-2">
            {items.map((item) => {
              const l = recurringLabel(item, ctx);
              const currency = l.account?.currency ?? base;
              return (
                <Link
                  key={item.id}
                  href={`/plan/recurring/${item.id}`}
                  className={cn("flex items-center gap-3 rounded-2xl px-3 py-3 hover:bg-surface-2", (item.paused || !item.nextDate) && "opacity-60")}
                >
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-full text-lg" style={{ background: l.color }}>
                    {l.icon}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="truncate font-medium">{l.title}</span>
                      {item.mode === "confirm" && <span className="shrink-0 rounded-full bg-surface-2 px-2 py-0.5 text-[11px] text-muted">asks first</span>}
                    </span>
                    <span className="block truncate text-sm text-muted">
                      {describeSchedule(item.schedule)}
                      {item.problem && <span className="text-negative"> · Paused: {item.problem}</span>}
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end">
                    <Money
                      minor={item.kind === "income" ? item.amount : item.kind === "expense" ? -item.amount : item.amount}
                      currency={currency}
                      tone={item.kind === "income" ? "positive" : "plain"}
                      signed={item.kind !== "transfer"}
                      className="font-medium"
                    />
                    <span className="flex items-center gap-1 text-sm text-muted">
                      {item.paused ? (
                        <>
                          <Pause size={12} /> Paused
                        </>
                      ) : item.nextDate ? (
                        <>
                          <Repeat size={12} /> {friendlyDate(item.nextDate, today)}
                        </>
                      ) : (
                        "Ended"
                      )}
                    </span>
                  </span>
                </Link>
              );
            })}
          </Card>
        )}
      </section>
    </div>
  );
}
