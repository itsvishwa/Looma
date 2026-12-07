import type { AccountWithBalance } from "./types";

export interface MoneySnapshot {
  /** Everything you own minus everything you owe (base currency, minor units). */
  netWorth: number;
  /** Money in bank accounts and cash (base). */
  cashAvailable: number;
  /** Total owed on credit cards (positive, base). */
  cardDebt: number;
  assets: number;
  liabilities: number;
}

export function snapshot(accounts: AccountWithBalance[]): MoneySnapshot {
  let assets = 0;
  let liabilities = 0;
  let cashAvailable = 0;
  let cardDebt = 0;
  for (const a of accounts) {
    if (a.archived) continue;
    if (a.type === "bank" || a.type === "cash") cashAvailable += a.balanceBase;
    if (a.type === "credit_card" && a.balanceBase < 0) cardDebt += -a.balanceBase;
    if (!a.includeInNetWorth) continue;
    if (a.balanceBase >= 0) assets += a.balanceBase;
    else liabilities += -a.balanceBase;
  }
  return { netWorth: assets - liabilities, cashAvailable, cardDebt, assets, liabilities };
}
