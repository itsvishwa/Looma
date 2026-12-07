import { addDays } from "./dates";

export interface ForecastAccount {
  id: string;
  name: string;
  currency: string;
  /** Balance today, account currency minor units. */
  balance: number;
  /** Base-currency minor units per account-currency minor unit (for the combined line). */
  rateToBase: number;
}

export interface ForecastEvent {
  date: string;
  accountId: string;
  /** Signed change in the account currency. */
  amount: number;
  label: string;
  kind: "recurring" | "card" | "loan" | "fd";
}

export interface AccountOutlook {
  id: string;
  name: string;
  currency: string;
  start: number;
  end: number;
  lowest: { date: string; balance: number };
  /** First day the balance drops below zero, if it does. */
  firstNegative?: { date: string; balance: number };
}

export interface Forecast {
  /** Combined balance of the included accounts per day, base currency. */
  days: Array<{ date: string; total: number }>;
  accounts: AccountOutlook[];
  events: ForecastEvent[];
}

/** Project balances day by day from today's balances and known future events. */
export function forecast(accounts: ForecastAccount[], events: ForecastEvent[], today: string, horizonDays: number): Forecast {
  const until = addDays(today, horizonDays);
  const known = new Set(accounts.map((a) => a.id));
  const inRange = events
    .filter((e) => known.has(e.accountId) && e.date >= today && e.date <= until && e.amount !== 0)
    .sort((a, b) => a.date.localeCompare(b.date) || a.amount - b.amount);
  const byDate = new Map<string, ForecastEvent[]>();
  for (const e of inRange) byDate.set(e.date, [...(byDate.get(e.date) ?? []), e]);

  const bal = new Map(accounts.map((a) => [a.id, a.balance]));
  const outlook = new Map<string, AccountOutlook>(
    accounts.map((a) => [a.id, { id: a.id, name: a.name, currency: a.currency, start: a.balance, end: a.balance, lowest: { date: today, balance: a.balance } }]),
  );
  for (const a of accounts) if (a.balance < 0) outlook.get(a.id)!.firstNegative = { date: today, balance: a.balance };

  const days: Forecast["days"] = [];
  for (let i = 0; i <= horizonDays; i++) {
    const date = addDays(today, i);
    for (const e of byDate.get(date) ?? []) {
      const next = bal.get(e.accountId)! + e.amount;
      bal.set(e.accountId, next);
      const o = outlook.get(e.accountId)!;
      if (next < o.lowest.balance) o.lowest = { date, balance: next };
      if (next < 0 && !o.firstNegative) o.firstNegative = { date, balance: next };
    }
    let total = 0;
    for (const a of accounts) total += Math.round(bal.get(a.id)! * a.rateToBase);
    days.push({ date, total });
  }
  for (const a of accounts) outlook.get(a.id)!.end = bal.get(a.id)!;
  return { days, accounts: [...outlook.values()], events: inRange };
}
