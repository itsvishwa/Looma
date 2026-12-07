/**
 * Domain types shared by server and client. Plain serialisable objects only
 * (ids are strings, dates are "YYYY-MM-DD" local calendar dates).
 */

export const ACCOUNT_TYPES = ["bank", "cash", "credit_card", "loan", "fixed_deposit"] as const;
export type AccountType = (typeof ACCOUNT_TYPES)[number];

export const ACCOUNT_TYPE_LABEL: Record<AccountType, string> = {
  bank: "Bank account",
  cash: "Cash / wallet",
  credit_card: "Credit card",
  loan: "Loan",
  fixed_deposit: "Fixed deposit",
};

export const ACCOUNT_GROUP_LABEL: Record<AccountType, string> = {
  bank: "Bank accounts",
  cash: "Cash",
  credit_card: "Credit cards",
  loan: "Loans",
  fixed_deposit: "Fixed deposits",
};

/** Accounts whose balance is money you owe (shown as a positive "you owe" amount). */
export function isDebtAccount(type: AccountType): boolean {
  return type === "credit_card" || type === "loan";
}

export interface LoanDetails {
  /** Amount originally borrowed (minor units). */
  principal: number;
  /** Interest rate per year, e.g. 12.5 for 12.5%. */
  annualRate: number;
  /** reducing: interest on what's still owed (most bank loans). flat: interest on the original amount every month. */
  rateType: "reducing" | "flat";
  tenureMonths: number;
  /** Date of the first monthly payment; later ones fall on the same day of the month. */
  firstPaymentDate: string;
  /** The monthly payment (EMI), minor units. */
  emi: number;
  /** The account you usually pay it from. */
  payFromAccountId?: string;
}

export interface FdDetails {
  /** Amount deposited (minor units). */
  principal: number;
  annualRate: number;
  /** How often interest is added to the deposit. "maturity": simple interest, paid at the end. */
  compounding: "monthly" | "quarterly" | "yearly" | "maturity";
  startDate: string;
  maturityDate: string;
  /** Where the money goes when it matures. */
  payoutAccountId?: string;
  autoRenew: boolean;
}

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
  /** Purchases being paid off in monthly installments on this card. */
  installments?: InstallmentPlan[];
}

/**
 * Something bought on a card and paid off in monthly installments (e.g. a phone over 12 months).
 * The whole amount counts as owed on the card, but only one installment is billed per statement.
 */
export interface InstallmentPlan {
  id: string;
  name: string;
  /** What the plan bills in total from `firstStatement` on (minor units). */
  total: number;
  /** The usual installment. The last one takes whatever is left, so rounding always adds up. */
  monthly: number;
  /** How many installments, from `firstStatement` on. */
  months: number;
  /** The statement that bills the first of these installments. */
  firstStatement: string;
  /** When it was bought, if after the card's tracking began. Before this the plan isn't counted. */
  startDate?: string;
  /** Settled early: from this date the rest is billed like normal spending. */
  closedOn?: string;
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
  loan?: LoanDetails;
  fd?: FdDetails;
  createdAt: string;
}

export interface AccountWithBalance extends Account {
  /** Current signed balance in the account currency (minor units). */
  balance: number;
  /** Current balance converted to the base currency (minor units). */
  balanceBase: number;
}

/**
 * lend:   money leaves your account to a person (lent to them, paid for them, or paying back what you owed).
 * borrow: money arrives from a person (borrowed from them, or them paying you back).
 * Neither counts as spending or income.
 */
export const TX_KINDS = ["expense", "income", "transfer", "adjustment", "lend", "borrow"] as const;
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
  /** For lend / borrow: who, and what it was. */
  personId?: string;
  personRole?: PersonRole;
  /** The interest part of a loan payment points at its loan. */
  loanId?: string;
  createdAt: string;
  updatedAt: string;
}

export const PERSON_ROLES = ["lent", "paid-for", "repaid-them", "borrowed", "got-back"] as const;
export type PersonRole = (typeof PERSON_ROLES)[number];

export function kindForRole(role: PersonRole): "lend" | "borrow" {
  return role === "borrowed" || role === "got-back" ? "borrow" : "lend";
}

export interface Person {
  id: string;
  name: string;
  note?: string;
  archived: boolean;
  createdAt: string;
}

export interface Goal {
  id: string;
  name: string;
  icon: string;
  /** Target in base-currency minor units. */
  target: number;
  targetDate?: string;
  /** Linked accounts: their balances count as saved. Empty → you track it by hand. */
  accountIds: string[];
  /** Saved by hand (base minor units), for goals without linked accounts. */
  saved: number;
  createdAt: string;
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
