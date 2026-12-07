import { loadContext } from "@/lib/server/context";
import { netWorthSeries } from "@/lib/server/networth";
import { formatDate } from "@/lib/domain/dates";
import { formatMoney } from "@/lib/money";
import { Card, PageHeader, RangeTabs, SectionTitle, cn, BackLink } from "@/components/ui";
import { Term } from "@/components/term";
import { LineChart } from "@/components/line-chart";

export const metadata = { title: "Net worth over time" };

const RANGES = { "6": 6, "12": 12, "24": 24, all: 600 } as const;

export default async function NetWorthPage({ searchParams }: PageProps<"/net-worth">) {
  const sp = await searchParams;
  const range = (typeof sp.range === "string" && sp.range in RANGES ? sp.range : "12") as keyof typeof RANGES;
  const ctx = await loadContext();
  const base = ctx.settings.baseCurrency;
  const series = await netWorthSeries(ctx, RANGES[range]);
  const first = series[0];
  const last = series.at(-1);
  const change = first && last ? last.netWorth - first.netWorth : 0;

  return (
    <div className="fade-in flex flex-col gap-8">
      <div>
        <BackLink href="/">Home</BackLink>
        <PageHeader title={<Term id="net-worth-history">Net worth over time</Term>} subtitle="What you own minus what you owe, at the end of each month." />
      </div>

      <Card className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-4xl font-semibold tracking-tight">{last ? formatMoney(last.netWorth, base) : "—"}</p>
            {series.length > 1 && change !== 0 && (
              <p className={cn("mt-1 text-sm", change > 0 ? "text-positive" : "text-muted")}>
                {change > 0 ? "↑" : "↓"} {formatMoney(Math.abs(change), base)} since {formatDate(`${first.month}-01`, { month: "long", year: "numeric" })}
              </p>
            )}
          </div>
          <RangeTabs
            options={Object.keys(RANGES) as Array<keyof typeof RANGES>}
            value={range}
            href={(r) => `/net-worth?range=${r}`}
            label="Range"
            render={(r) => (r === "all" ? "All" : `${r}M`)}
          />
        </div>
        {series.length > 1 ? (
          <LineChart points={series.map((p) => ({ x: p.month, y: p.netWorth }))} currency={base} label="Net worth by month" zeroLine={series.some((p) => p.netWorth < 0)} />
        ) : (
          <p className="py-6 text-center text-sm text-muted">Your chart starts filling in next month. 🌱</p>
        )}
        <p className="text-xs text-muted">
          Built from your accounts&apos; history, using each month&apos;s exchange rates. Fixed deposits count at the amount deposited until their interest is added.
        </p>
      </Card>

      <section>
        <SectionTitle>Month by month</SectionTitle>
        <Card className="overflow-x-auto p-2">
          <table className="w-full text-sm tabular-nums">
            <thead className="text-left text-xs text-muted">
              <tr>
                <th className="px-3 py-2 font-medium">Month</th>
                <th className="px-3 py-2 text-right font-medium">
                  <Term id="assets">You own</Term>
                </th>
                <th className="px-3 py-2 text-right font-medium">
                  <Term id="liabilities">You owe</Term>
                </th>
                <th className="px-3 py-2 text-right font-medium">Net worth</th>
                <th className="px-3 py-2 text-right font-medium">Change</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {[...series].reverse().map((p, i, arr) => {
                const prev = arr[i + 1];
                const d = prev ? p.netWorth - prev.netWorth : null;
                return (
                  <tr key={p.month}>
                    <td className="whitespace-nowrap px-3 py-2.5">{formatDate(`${p.month}-01`, { month: "short", year: "numeric" })}</td>
                    <td className="px-3 py-2.5 text-right text-muted">{formatMoney(p.assets, base)}</td>
                    <td className="px-3 py-2.5 text-right text-muted">{formatMoney(p.liabilities, base)}</td>
                    <td className="px-3 py-2.5 text-right font-medium">{formatMoney(p.netWorth, base)}</td>
                    <td className={cn("px-3 py-2.5 text-right", d !== null && d > 0 ? "text-positive" : "text-muted")}>
                      {d === null ? "" : `${d > 0 ? "+" : d < 0 ? "−" : ""}${formatMoney(Math.abs(d), base)}`}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      </section>
    </div>
  );
}
