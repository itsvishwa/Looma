import { addMonths, monthEnd } from "./dates";

export interface HistoryAccount {
  id: string;
  currency: string;
  openingBalance: number;
  openingDate: string;
  includeInNetWorth: boolean;
}

export interface NetWorthPoint {
  month: string; // "YYYY-MM"
  netWorth: number;
  assets: number;
  liabilities: number;
}

/** Months from `from` to `to` inclusive, as "YYYY-MM". */
export function monthsBetween(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = `${from}-01`; d.slice(0, 7) <= to && out.length < 600; d = addMonths(d, 1)) out.push(d.slice(0, 7));
  return out;
}

/**
 * Net worth at the end of each month: every account's balance on that day
 * (opening balance plus everything posted up to then), converted at that day's rate.
 * Accounts only count from the month they were added.
 */
export function netWorthHistory(
  accounts: HistoryAccount[],
  /** Sum of postings per account per month. */
  monthly: Record<string, Record<string, number>>,
  months: string[],
  /** Base-currency minor units per minor unit of `currency` at the end of `month`, or null if unknown. */
  rateOn: (currency: string, month: string) => number | null,
): NetWorthPoint[] {
  const running = new Map<string, number>();
  // Postings from months before the window still count.
  const first = months[0];
  for (const a of accounts) {
    let b = a.openingBalance;
    for (const [m, v] of Object.entries(monthly[a.id] ?? {})) if (m < first) b += v;
    running.set(a.id, b);
  }
  return months.map((month) => {
    const end = monthEnd(`${month}-01`);
    let assets = 0;
    let liabilities = 0;
    for (const a of accounts) {
      const b = running.get(a.id)! + (monthly[a.id]?.[month] ?? 0);
      running.set(a.id, b);
      if (!a.includeInNetWorth || a.openingDate > end) continue;
      const rate = rateOn(a.currency, month);
      if (rate === null) continue;
      const base = Math.round(b * rate);
      if (base >= 0) assets += base;
      else liabilities += -base;
    }
    return { month, netWorth: assets - liabilities, assets, liabilities };
  });
}
