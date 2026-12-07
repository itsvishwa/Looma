import "server-only";
import { accountPostings } from "./transactions";
import { cardCycle, statementHistory, type CardAccountInfo } from "@/lib/domain/statement";
import type { AccountWithBalance } from "@/lib/domain/types";

/** Statement cycle and recent statements for a credit card account. */
export async function cardStatements(account: AccountWithBalance, today: string, history = 6) {
  if (account.type !== "credit_card" || !account.card) return null;
  const postings = await accountPostings(account.id);
  const info: CardAccountInfo = { openingBalance: account.openingBalance, openingDate: account.openingDate, card: account.card };
  return { cycle: cardCycle(info, postings, today), history: statementHistory(info, postings, today, history) };
}
