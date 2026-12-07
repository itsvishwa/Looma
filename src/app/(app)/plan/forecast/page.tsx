import Link from "next/link";
import { TriangleAlert } from "lucide-react";
import { loadContext } from "@/lib/server/context";
import { buildForecast } from "@/lib/server/forecast";
import { formatDate, friendlyDate } from "@/lib/domain/dates";
import { formatMoney } from "@/lib/money";
import { Card, EmptyState, LinkButton, Money, Notice, PageHeader, RangeTabs, SectionTitle, cn, BackLink } from "@/components/ui";
import { Term } from "@/components/term";
import { LineChart } from "@/components/line-chart";

export const metadata = { title: "Cash-flow forecast" };

const HORIZONS = [30, 60, 90] as const;

export default async function ForecastPage({ searchParams }: PageProps<"/plan/forecast">) {
  const sp = await searchParams;
  const days = HORIZONS.find((h) => String(h) === sp.days) ?? 30;
  const ctx = await loadContext();
  const base = ctx.settings.baseCurrency;
  const f = await buildForecast(ctx, days);
  const lowest = f.days.reduce((m, d) => (d.total < m.total ? d : m), f.days[0]);
  const dips = f.accounts.filter((a) => a.firstNegative);
  const name = (id: string) => ctx.accountsById[id]?.name ?? "Account";

  return (
    <div className="fade-in flex flex-col gap-8">
      <div>
        <BackLink href="/plan">Plan</BackLink>
        <PageHeader title={<Term id="forecast">Cash-flow forecast</Term>} subtitle="Where your bank and cash balances are heading." />
      </div>

      {f.accounts.length === 0 ? (
        <EmptyState icon="🏦" title="No bank or cash accounts yet">
          Add the accounts you spend from, and Looma shows where their balances are heading.
          <div className="mt-4">
            <LinkButton href="/accounts/new">Add an account</LinkButton>
          </div>
        </EmptyState>
      ) : (
        <>
          {dips.length > 0 && (
            <div className="flex flex-col gap-3">
              {dips.map((a) => (
                <Notice key={a.id} tone="warn" icon={<TriangleAlert size={18} />}>
                <strong>{a.name}</strong> could go below zero{" "}
                {a.firstNegative!.date === ctx.today ? "today" : `on ${formatDate(a.firstNegative!.date, { weekday: "short", day: "numeric", month: "short" })}`} (
                {formatMoney(a.firstNegative!.balance, a.currency)}). Moving a little money in before then would cover it.
                </Notice>
              ))}
            </div>
          )}

          <Card className="flex flex-col gap-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-sm text-muted">Bank and cash in {days} days</p>
                <p className="mt-1 text-4xl font-semibold tracking-tight">{formatMoney(f.days.at(-1)!.total, base)}</p>
                <p className="mt-1 text-sm text-muted">
                  Lowest: {formatMoney(lowest.total, base)} on {formatDate(lowest.date, { day: "numeric", month: "short" })}
                </p>
              </div>
              <RangeTabs options={HORIZONS} value={days} href={(h) => `/plan/forecast?days=${h}`} label="How far ahead" render={(h) => `${h} days`} />
            </div>
            <LineChart points={f.days.map((d) => ({ x: d.date, y: d.total }))} currency={base} label={`Bank and cash balance over the next ${days} days`} zeroLine={lowest.total < 0} />
            <p className="text-xs text-muted">
              Includes repeating items, card bills, loan payments and deposits maturing. Everyday spending isn&apos;t included, so leave some room.
            </p>
          </Card>

          <section>
            <SectionTitle>By account</SectionTitle>
            <Card className="flex flex-col divide-y divide-line p-2">
              {f.accounts.map((a) => (
                <div key={a.id} className="flex items-center gap-3 px-3 py-3 text-sm">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{a.name}</span>
                    <span className={cn("block truncate", a.lowest.balance < 0 ? "text-negative" : "text-muted")}>
                      Lowest {formatMoney(a.lowest.balance, a.currency)} {a.lowest.date === ctx.today ? "today" : `on ${formatDate(a.lowest.date)}`}
                    </span>
                  </span>
                  <span className="shrink-0 text-right tabular-nums">
                    <span className="block text-muted">{formatMoney(a.start, a.currency)} →</span>
                    <span className="block font-medium">{formatMoney(a.end, a.currency)}</span>
                  </span>
                </div>
              ))}
            </Card>
          </section>

          <section>
            <SectionTitle>What&apos;s expected</SectionTitle>
            {f.events.length === 0 ? (
              <p className="px-1 text-sm text-muted">
                Nothing scheduled yet. Add your salary and bills under{" "}
                <Link href="/plan#recurring" className="underline">
                  Repeating
                </Link>{" "}
                to make the forecast useful.
              </p>
            ) : (
              <Card className="p-2">
                <ul className="divide-y divide-line">
                  {f.events.map((e, i) => (
                    <li key={i} className="flex items-center gap-3 px-3 py-2.5 text-sm">
                      <span className="w-20 shrink-0 text-muted">{friendlyDate(e.date, ctx.today)}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate">{e.label}</span>
                        <span className="block truncate text-xs text-muted">{name(e.accountId)}</span>
                      </span>
                      <Money minor={e.amount} currency={ctx.accountsById[e.accountId]?.currency ?? base} signed tone={e.amount > 0 ? "positive" : "plain"} className="shrink-0" />
                    </li>
                  ))}
                </ul>
              </Card>
            )}
          </section>
        </>
      )}
    </div>
  );
}
