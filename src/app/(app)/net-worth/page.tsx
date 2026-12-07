import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { loadContext } from "@/lib/server/context";
import { netWorthSeries } from "@/lib/server/networth";
import { formatDate } from "@/lib/domain/dates";
import { formatMoney } from "@/lib/money";
import { Card, PageHeader, SectionTitle, cn } from "@/components/ui";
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
    <div className="fade-in flex flex-col gap-6">
      <Link href="/" className="-ml-2 -mb-2 flex w-fit items-center gap-1 rounded-full px-2 py-1 text-sm text-muted hover:text-ink">
        <ChevronLeft size={16} /> Home
      </Link>
      <PageHeader title={<Term id="net-worth-history">Net worth over time</Term>} subtitle="What you own minus what you owe, at the end of each month." />

      <Card className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-4xl font-semibold tracking-tight">{last ? formatMoney(last.netWorth, base) : "—"}</p>
            {series.length > 1 && (
              <p className={cn("mt-1 text-sm", change >= 0 ? "text-positive" : "text-muted")}>
                {change >= 0 ? "↑" : "↓"} {formatMoney(Math.abs(change), base)} since {formatDate(`${first.month}-01`, { month: "long", year: "numeric" })}
              </p>
            )}
          </div>
          <div className="flex gap-1 rounded-full bg-surface-2 p-1 text-sm" role="tablist" aria-label="Range">
            {(Object.keys(RANGES) as Array<keyof typeof RANGES>).map((r) => (
              <Link
                key={r}
                href={`/net-worth?range=${r}`}
                scroll={false}
                role="tab"
                aria-selected={r === range}
                className={cn("rounded-full px-3 py-1", r === range ? "bg-surface font-medium shadow-soft" : "text-muted hover:text-ink")}
              >
                {r === "all" ? "All" : `${r}M`}
              </Link>
            ))}
          </div>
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
