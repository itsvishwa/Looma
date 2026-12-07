/**
 * Domain types shared by server and client. Plain serialisable objects only
 * (ids are strings, dates are "YYYY-MM-DD" local calendar dates).
 */

export const ACCOUNT_TYPES = ["bank", "cash", "credit_card"] as const;
// Phase 3 adds: "loan", "fixed_deposit".
export type AccountType = (typeof ACCOUNT_TYPES)[number];

export const ACCOUNT_TYPE_LABEL: Record<AccountType, string> = {
  bank: "Bank account",
  cash: "Cash / wallet",
  credit_card: "Credit card",
};

export const ACCOUNT_GROUP_LABEL: Record<AccountType, string> = {
  bank: "Bank accounts",
  cash: "Cash",
  credit_card: "Credit cards",
};

export interface CardDetails {
  /** Credit limit in minor units of the card currency. */
  creditLimit: number;
  /** Day of month the statement is generated (1–31). */
  statementDay: number;
  /** Day of month the payment is due (1–31). */
  dueDay: number;
  /** Annual percentage rate, e.g. 28 for 28%. Optional. */
  apr?: number;
}

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  currency: string;
  /** Signed minor units. For credit cards, money owed is negative. */
  openingBalance: number;
  openingDate: string;
  institution?: string;
  color: string;
  includeInNetWorth: boolean;
  archived: boolean;
  card?: CardDetails;
  createdAt: string;
}

export interface AccountWithBalance extends Account {
  /** Current signed balance in the account currency (minor units). */
  balance: number;
  /** Current balance converted to the base currency (minor units). */
  balanceBase: number;
}

export const TX_KINDS = ["expense", "income", "transfer", "adjustment"] as const;
export type TxKind = (typeof TX_KINDS)[number];

export interface Posting {
  accountId: string;
  /** Signed change to the account balance, in the account currency. */
  amount: number;
}

export interface Transaction {
  id: string;
  kind: TxKind;
  date: string;
  accountId: string;
  /** Positive minor units in the source account currency (signed for adjustments). */
  amount: number;
  currency: string;
  toAccountId?: string;
  /** Positive minor units received in the destination account currency. */
  toAmount?: number;
  toCurrency?: string;
  categoryId?: string;
  payee?: string;
  note?: string;
  postings: Posting[];
  /** Amount converted to the base currency at the transaction date (positive, or signed for adjustments). */
  baseAmount: number;
  baseCurrency: string;
  source: "manual" | "import" | "recurring";
  createdAt: string;
  updatedAt: string;
}

export interface Category {
  id: string;
  name: string;
  kind: "expense" | "income";
  icon: string;
  color: string;
  archived: boolean;
  order: number;
}

export interface OwnerSettings {
  baseCurrency: string;
  /** Manual exchange-rate overrides: 1 unit of CODE = value units of base currency. */
  fxOverrides: Record<string, number>;
}

/** Soft, calm palette for accounts and categories. */
export const SOFT_COLORS = [
  "#7FA99B", // sage
  "#8FA7C9", // dusty blue
  "#C9A27E", // sand
  "#B79CC4", // lavender
  "#D3A6A1", // rose clay
  "#9DB8A8", // mint
  "#A8A39A", // stone
  "#D9B97A", // soft amber
  "#93B5C6", // sky
  "#C7B5A3", // oat
] as const;
