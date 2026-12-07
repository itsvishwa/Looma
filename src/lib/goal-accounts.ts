import { formatMoney } from "@/lib/money";
import type { AccountWithBalance, Goal } from "@/lib/domain/types";

/** Accounts a goal can count: anything that holds money (not cards or loans). */
export function goalAccountOptions(accounts: AccountWithBalance[]) {
  return accounts
    .filter((a) => a.type === "bank" || a.type === "cash" || a.type === "fixed_deposit")
    .map((a) => ({ id: a.id, name: a.name, hint: formatMoney(a.balance, a.currency) }));
}

/** How much is saved towards a goal, in base currency. */
export function goalSaved(goal: Goal, accountsById: Record<string, AccountWithBalance>): number {
  if (goal.accountIds.length === 0) return goal.saved;
  return goal.accountIds.reduce((s, id) => s + Math.max(0, accountsById[id]?.balanceBase ?? 0), 0);
}
