import type { TxKind } from "./types";

interface Acc {
  id: string;
  type: string;
}

/**
 * Which account quick-add should pre-select:
 * the one you last used for this kind, otherwise a sensible guess
 * (income never defaults to a credit card).
 */
export function defaultAccountFor(
  kind: TxKind,
  accounts: Acc[],
  lastByKind: Partial<Record<TxKind, string>>,
  avoidId?: string,
): string {
  const ok = (a: Acc | undefined) => Boolean(a) && a!.id !== avoidId && !(kind === "income" && a!.type === "credit_card");
  const last = accounts.find((a) => a.id === lastByKind[kind]);
  if (ok(last)) return last!.id;
  const nonCard = accounts.find((a) => a.type !== "credit_card" && a.id !== avoidId);
  if (nonCard) return nonCard.id;
  return accounts.find((a) => a.id !== avoidId)?.id ?? accounts[0]?.id ?? "";
}
