import "server-only";
import { loadContext } from "./context";
import { recentPayees } from "./transactions";
import { listRules } from "./rules";
import type { QAAccount } from "@/components/quick-add";

export async function quickAddData() {
  const ctx = await loadContext();
  const [payees, rules] = await Promise.all([recentPayees(), listRules()]);
  const accounts: QAAccount[] = ctx.accounts.map((a) => ({
    id: a.id,
    name: a.name,
    type: a.type,
    currency: a.currency,
    color: a.color,
    balance: a.balance,
  }));
  return { ctx, payees, accounts, rules };
}
