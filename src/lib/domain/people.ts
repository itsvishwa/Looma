import type { PersonRole } from "./types";

export const ROLE_LABEL: Record<PersonRole, { title: (name: string) => string; short: string }> = {
  lent: { title: (n) => `Lent to ${n}`, short: "I lent them money" },
  "paid-for": { title: (n) => `Paid for ${n}`, short: "I paid for something of theirs" },
  "repaid-them": { title: (n) => `Paid ${n} back`, short: "I paid them back" },
  borrowed: { title: (n) => `Borrowed from ${n}`, short: "I borrowed from them" },
  "got-back": { title: (n) => `${n} paid me back`, short: "They paid me back" },
};

/**
 * What a person owes you (positive) or you owe them (negative), from their lend/borrow entries.
 * Amounts are in base currency.
 */
export function personBalance(entries: Array<{ kind: "lend" | "borrow"; baseAmount: number }>): number {
  return entries.reduce((s, e) => s + (e.kind === "lend" ? e.baseAmount : -e.baseAmount), 0);
}
