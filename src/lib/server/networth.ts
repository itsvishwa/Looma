import "server-only";
import { rateTable } from "./fx";
import { monthlyPostingTotals } from "./transactions";
import { monthsBetween, netWorthHistory } from "@/lib/domain/networth";
import { addMonths, monthEnd } from "@/lib/domain/dates";
import { rateBetween } from "@/lib/domain/fx";
import { minorRatio } from "@/lib/money";
import type { Account } from "@/lib/domain/types";

interface Ctx {
  today: string;
  allAccounts: Account[];
  settings: { baseCurrency: string; fxOverrides: Record<string, number> };
}

/** Net worth at the end of each of the last `months` months (this month = today), using each month's exchange rates. */
export async function netWorthSeries(ctx: Ctx, months = 12) {
  const base = ctx.settings.baseCurrency;
  const thisMonth = ctx.today.slice(0, 7);
  const earliest = ctx.allAccounts.map((a) => a.openingDate.slice(0, 7)).sort()[0] ?? thisMonth;
  const windowStart = addMonths(`${thisMonth}-01`, -(months - 1)).slice(0, 7);
  const list = monthsBetween(earliest > windowStart ? earliest : windowStart, thisMonth);
  const [monthly, tables] = await Promise.all([
    monthlyPostingTotals(),
    Promise.all(list.map((m) => rateTable(base, ctx.settings.fxOverrides, m === thisMonth ? undefined : monthEnd(`${m}-01`)))),
  ]);
  const tableFor = Object.fromEntries(list.map((m, i) => [m, tables[i]]));
  return netWorthHistory(ctx.allAccounts, monthly, list, (cur, m) => {
    const r = rateBetween(cur, base, tableFor[m]);
    return r === null ? null : minorRatio(cur, base, r);
  });
}
