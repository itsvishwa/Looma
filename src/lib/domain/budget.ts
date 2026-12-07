import type { Budget } from "./types";

/** "2026-12" → "2027-01" style month arithmetic. */
export function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split("-").map(Number);
  const t = y * 12 + (m - 1) + by;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
}

/** Months from `from` to `to` inclusive (empty if from > to). */
export function monthRange(from: string, to: string, max = 120): string[] {
  const out: string[] = [];
  for (let m = from; m <= to && out.length < max; m = shiftMonth(m, 1)) out.push(m);
  return out;
}

/** How far back rollover looks. Keeps very old months from dominating. */
export const ROLLOVER_MONTHS = 12;

export interface BudgetStatus {
  /** This month's budget plus anything carried in. */
  available: number;
  /** Carried in from earlier months (negative if you overspent before). */
  carried: number;
  spent: number;
  /** available − spent (negative when over). */
  left: number;
  /** Share of `available` spent, 0–100+. */
  percent: number;
  level: "calm" | "watch" | "over";
}

/**
 * Where a budget stands in `month`, given base-currency spending per month for its category.
 * Gentle warnings: "watch" from 80%, "over" from 100%.
 */
export function budgetStatus(budget: Budget, month: string, spentByMonth: Record<string, number>): BudgetStatus {
  let carried = 0;
  if (budget.rollover && budget.startMonth < month) {
    const from = [budget.startMonth, shiftMonth(month, -ROLLOVER_MONTHS)].sort().at(-1)!;
    for (const m of monthRange(from, shiftMonth(month, -1))) carried += budget.amount - (spentByMonth[m] ?? 0);
  }
  const available = budget.amount + carried;
  const spent = spentByMonth[month] ?? 0;
  const left = available - spent;
  const percent = available > 0 ? Math.round((spent / available) * 1000) / 10 : spent > 0 ? 100 : 0;
  return { available, carried, spent, left, percent, level: percent >= 100 ? "over" : percent >= 80 ? "watch" : "calm" };
}

/** How far through the month `today` is, 0–100. Used for "on pace" hints. */
export function monthProgress(today: string): number {
  const [y, m, d] = today.split("-").map(Number);
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Math.round((d / days) * 100);
}
