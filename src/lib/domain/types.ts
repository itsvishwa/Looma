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
  /** Minimum payment rule: this % of the statement balance… */
  minPaymentPercent?: number;
  /** …but never less than this (minor units). */
  minPaymentFloor?: number;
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
  /** Set when posted by a recurring item. */
  recurringId?: string;
  /** Set when added by a statement import (lets you undo the whole import). */
  importBatchId?: string;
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

// ——— Phase 2: automation ———

export type Frequency = "monthly" | "weekly" | "yearly" | "days";

export interface Schedule {
  freq: Frequency;
  /** Every N months / weeks / years / days. */
  interval: number;
  /** First occurrence ("YYYY-MM-DD"). Monthly and yearly repeat on this day (short months clamp). */
  startDate: string;
  /** Stop after this many occurrences… */
  endAfter?: number;
  /** …or after this date. */
  endDate?: string;
}

export interface RecurringItem {
  id: string;
  kind: "expense" | "income" | "transfer";
  accountId: string;
  toAccountId?: string;
  /** Minor units in the account currency. */
  amount: number;
  /** For cross-currency transfers: amount received (minor units). */
  toAmount?: number;
  categoryId?: string;
  payee?: string;
  note?: string;
  schedule: Schedule;
  /** auto: posted on the day by itself. confirm: waits for you to confirm (for bills that vary). */
  mode: "auto" | "confirm";
  /** Next date not yet posted, or null when the schedule has ended. */
  nextDate: string | null;
  /** How many occurrences were posted or skipped so far. */
  count: number;
  paused: boolean;
  createdAt: string;
}

export type RuleMatch = "contains" | "starts" | "equals" | "regex";

export interface Rule {
  id: string;
  /** Text to look for in the payee / description. */
  pattern: string;
  match: RuleMatch;
  /** Only for this kind (optional). */
  kind?: "expense" | "income";
  /** Optional amount range, in minor units of the transaction currency. */
  minAmount?: number;
  maxAmount?: number;
  /** What to do when it matches. */
  categoryId?: string;
  renameTo?: string;
  order: number;
  createdAt: string;
}

export interface Budget {
  id: string;
  categoryId: string;
  /** Monthly amount in base-currency minor units. */
  amount: number;
  /** Carry unspent (or overspent) money into the next month. */
  rollover: boolean;
  /** First month the budget applies ("YYYY-MM"). Rollover counts from here. */
  startMonth: string;
  createdAt: string;
}

export interface ImportMapping {
  /** 0-based index of the header row. */
  headerRow: number;
  dateCol: number;
  dateFormat: DateFormat;
  descCol: number;
  /** "single": one signed amount column. "split": separate money-out / money-in columns. */
  amountMode: "single" | "split";
  amountCol?: number;
  debitCol?: number;
  creditCol?: number;
  /** Flip signs for statements that show spending as positive numbers (common for cards). */
  invert: boolean;
}

export type DateFormat = "YMD" | "DMY" | "MDY";

export interface ImportTemplate {
  id: string;
  name: string;
  /** Lower-cased header cells, used to recognise the same bank's file next time. */
  signature: string;
  mapping: ImportMapping;
  accountId?: string;
  createdAt: string;
}
