import type { Account, Category, RecurringItem } from "@/lib/domain/types";

interface Ctx {
  accountsById: Record<string, Account>;
  categoriesById: Record<string, Category>;
}

/** How a repeating item is shown in lists: "Netflix", "Salary", "Wallet → Savings". */
export function recurringLabel(item: RecurringItem, ctx: Ctx) {
  const cat = item.categoryId ? ctx.categoriesById[item.categoryId] : undefined;
  const from = ctx.accountsById[item.accountId];
  const to = item.toAccountId ? ctx.accountsById[item.toAccountId] : undefined;
  const title = item.payee || (item.kind === "transfer" ? `${from?.name ?? "?"} → ${to?.name ?? "?"}` : cat?.name) || (item.kind === "income" ? "Income" : "Expense");
  const icon = item.kind === "transfer" ? "🔄" : (cat?.icon ?? (item.kind === "income" ? "💰" : "🔁"));
  return { title, icon, color: cat ? cat.color + "33" : "var(--surface-2)", account: from };
}

