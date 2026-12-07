import type { Posting, TxKind } from "./types";

export interface PostingInput {
  kind: TxKind;
  accountId: string;
  amount: number;
  toAccountId?: string;
  toAmount?: number;
}

/**
 * How a transaction changes account balances.
 *
 * - expense:    money leaves the account (a card purchase makes the card more negative = you owe more)
 * - income:     money arrives in the account
 * - transfer:   money moves between your own accounts (incl. paying a credit card bill). Not spending.
 * - adjustment: a signed correction so the app matches what the bank says.
 */
export function postingsFor(tx: PostingInput): Posting[] {
  switch (tx.kind) {
    case "expense":
      return [{ accountId: tx.accountId, amount: -Math.abs(tx.amount) }];
    case "income":
    case "borrow":
      return [{ accountId: tx.accountId, amount: Math.abs(tx.amount) }];
    case "lend":
      return [{ accountId: tx.accountId, amount: -Math.abs(tx.amount) }];
    case "adjustment":
      return [{ accountId: tx.accountId, amount: tx.amount }];
    case "transfer": {
      if (!tx.toAccountId) throw new Error("A transfer needs a destination account");
      if (tx.toAccountId === tx.accountId) throw new Error("Choose two different accounts");
      return [
        { accountId: tx.accountId, amount: -Math.abs(tx.amount) },
        { accountId: tx.toAccountId, amount: Math.abs(tx.toAmount ?? tx.amount) },
      ];
    }
  }
}

/** Sum postings per account on top of opening balances. */
export function computeBalances(
  openingBalances: Record<string, number>,
  postings: Posting[],
): Record<string, number> {
  const out: Record<string, number> = { ...openingBalances };
  for (const p of postings) {
    out[p.accountId] = (out[p.accountId] ?? 0) + p.amount;
  }
  return out;
}
