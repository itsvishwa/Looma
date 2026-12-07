import { addDays, makeDate, nextDayOfMonth, parts } from "./dates";
import type { CardDetails } from "./types";
import { unbilledInstallments } from "./installments";

/** A dated change to a card's balance. Negative = a charge (you owe more), positive = a payment or refund. */
export interface CardPosting {
  date: string;
  amount: number;
}

export interface CardAccountInfo {
  openingBalance: number;
  openingDate: string;
  card: CardDetails;
}

export interface Statement {
  /** The day the statement was generated. */
  date: string;
  /** Payment due date for this statement. */
  dueDate: string;
  /** What the statement said you owe (positive minor units). */
  balance: number;
  /** Payments and refunds after the statement date, up to the due date (or today). */
  paid: number;
  /** balance − paid, never below 0. */
  remaining: number;
  /** Minimum payment, if the card has a minimum-payment rule. */
  minimum?: number;
  /** Minimum still to pay. */
  minimumRemaining?: number;
  status: "nothing" | "paid" | "due" | "overdue" | "partly-paid-late";
}

/** Most recent statement date on or before `date`. */
export function statementOnOrBefore(statementDay: number, date: string): string {
  const { y, m } = parts(date);
  const thisMonth = makeDate(y, m, statementDay);
  return thisMonth <= date ? thisMonth : makeDate(y, m - 1, statementDay);
}

/** The payment due date for a statement: the first due-day after the statement date. */
export function dueDateFor(statementDate: string, dueDay: number): string {
  return nextDayOfMonth(dueDay, addDays(statementDate, 1));
}

function balanceOn(info: CardAccountInfo, postings: CardPosting[], date: string): number {
  let b = info.openingBalance;
  for (const p of postings) if (p.date <= date && p.date >= info.openingDate) b += p.amount;
  return b;
}

export function minimumPayment(balance: number, card: CardDetails): number | undefined {
  if (card.minPaymentPercent === undefined && card.minPaymentFloor === undefined) return undefined;
  if (balance <= 0) return 0;
  const pct = Math.round((balance * (card.minPaymentPercent ?? 0)) / 100);
  return Math.min(balance, Math.max(pct, card.minPaymentFloor ?? 0));
}

/** One statement cycle: what was billed on `statementDate` and how much of it has been paid. */
export function statementFor(info: CardAccountInfo, postings: CardPosting[], statementDate: string, today: string): Statement {
  const dueDate = dueDateFor(statementDate, info.card.dueDay);
  // Statement from before tracking started: if its due date was still ahead when you started,
  // assume what you owed then was billed; if it had already passed, it was settled before Looma.
  // Installments that haven't reached a statement yet are owed, but not billed.
  const balance =
    statementDate >= info.openingDate || dueDate >= info.openingDate
      ? Math.max(0, -balanceOn(info, postings, statementDate) - unbilledInstallments(info.card, statementDate))
      : 0;
  const paidUntil = [dueDate, today].sort()[0];
  const paid = postings
    .filter((p) => p.amount > 0 && p.date > statementDate && p.date <= paidUntil && p.date >= info.openingDate)
    .reduce((s, p) => s + p.amount, 0);
  const remaining = Math.max(0, balance - paid);
  const minimum = minimumPayment(balance, info.card);
  const status: Statement["status"] =
    balance === 0 ? "nothing" : remaining === 0 ? "paid" : today > dueDate ? (paid > 0 ? "partly-paid-late" : "overdue") : "due";
  return {
    date: statementDate,
    dueDate,
    balance,
    paid,
    remaining,
    ...(minimum !== undefined ? { minimum, minimumRemaining: Math.max(0, minimum - paid) } : {}),
    status,
  };
}

export interface CardCycle {
  /** The latest statement (on or before today). */
  current: Statement;
  /** Charges since that statement (positive minor units): they'll be on the next one. */
  unbilled: number;
  nextStatementDate: string;
}

export function cardCycle(info: CardAccountInfo, postings: CardPosting[], today: string): CardCycle {
  const last = statementOnOrBefore(info.card.statementDay, today);
  const nextStatementDate = makeDate(parts(last).y, parts(last).m + 1, info.card.statementDay);
  const charges = -postings.filter((p) => p.amount < 0 && p.date > last && p.date <= today).reduce((s, p) => s + p.amount, 0);
  // A purchase on an installment plan only puts one installment on the next bill; existing plans add their next one.
  const planShift = unbilledInstallments(info.card, nextStatementDate) - unbilledInstallments(info.card, last);
  return {
    current: statementFor(info, postings, last, today),
    unbilled: Math.max(0, charges - planShift),
    nextStatementDate,
  };
}

/** Past statements, newest first, back to when tracking started (at most `max`). */
export function statementHistory(info: CardAccountInfo, postings: CardPosting[], today: string, max = 6): Statement[] {
  const out: Statement[] = [];
  let date = statementOnOrBefore(info.card.statementDay, today);
  // Only statements since tracking started: earlier ones can't be judged fairly.
  while (out.length < max && date >= info.openingDate) {
    out.push(statementFor(info, postings, date, today));
    const { y, m } = parts(date);
    date = makeDate(y, m - 1, info.card.statementDay);
  }
  return out;
}
