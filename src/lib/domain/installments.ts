import { addDays, makeDate, nextDayOfMonth, parts } from "./dates";
import type { CardDetails, InstallmentPlan } from "./types";

/** The statement date that bills installment number `i` (0-based). */
export function installmentDate(plan: InstallmentPlan, statementDay: number, i: number): string {
  const { y, m } = parts(plan.firstStatement);
  return makeDate(y, m + i, statementDay);
}

/** Total billed after `n` installments. The last installment takes the remainder. */
export function billedAfter(plan: InstallmentPlan, n: number): number {
  if (n <= 0) return 0;
  return n >= plan.months ? plan.total : n * plan.monthly;
}

/** How many installments have been billed on statements up to and including `date`. */
export function billedCount(plan: InstallmentPlan, statementDay: number, date: string): number {
  let n = 0;
  while (n < plan.months && installmentDate(plan, statementDay, n) <= date) n++;
  return n;
}

/** What this plan still has to bill, as of `date` (minor units). Zero before it began or once settled. */
export function unbilledOn(plan: InstallmentPlan, statementDay: number, date: string): number {
  if (plan.startDate && date < plan.startDate) return 0;
  if (plan.closedOn && date >= plan.closedOn) return 0;
  return plan.total - billedAfter(plan, billedCount(plan, statementDay, date));
}

/** Everything on the card's installment plans that hasn't reached a statement yet. */
export function unbilledInstallments(card: CardDetails, date: string): number {
  return (card.installments ?? []).reduce((s, p) => s + unbilledOn(p, card.statementDay, date), 0);
}

export interface PlanStatus {
  billed: number;
  left: number;
  /** Still to be billed today. */
  unbilled: number;
  next?: { date: string; amount: number };
  done: boolean;
}

export function planStatus(plan: InstallmentPlan, statementDay: number, today: string): PlanStatus {
  const billed = plan.closedOn && today >= plan.closedOn ? plan.months : billedCount(plan, statementDay, today);
  const left = plan.months - billed;
  const unbilled = unbilledOn(plan, statementDay, today);
  const next =
    left > 0
      ? { date: installmentDate(plan, statementDay, billed), amount: billedAfter(plan, billed + 1) - billedAfter(plan, billed) }
      : undefined;
  return { billed, left, unbilled, next, done: left === 0 };
}

/** The first statement on or after a purchase date: that's where its first installment lands. */
export function firstStatementFrom(statementDay: number, date: string): string {
  return nextDayOfMonth(statementDay, date);
}

/** The first statement strictly after `date`. For "installments not on a statement yet" as of that date. */
export function firstStatementAfter(statementDay: number, date: string): string {
  return nextDayOfMonth(statementDay, addDays(date, 1));
}

/**
 * A plan described the way a statement shows it: `left` installments of `monthly` still to come,
 * optionally with the exact amount still to be billed (banks often round the last one).
 */
export function planFromRemaining(input: {
  id: string;
  name: string;
  monthly: number;
  left: number;
  exactTotal?: number;
  statementDay: number;
  asOf: string;
  startDate?: string;
}): InstallmentPlan {
  return {
    id: input.id,
    name: input.name,
    monthly: input.monthly,
    months: input.left,
    total: input.exactTotal ?? input.monthly * input.left,
    firstStatement: firstStatementAfter(input.statementDay, input.asOf),
    ...(input.startDate ? { startDate: input.startDate } : {}),
  };
}

/** A plan for a new purchase: `total` split over `months`, starting on the first statement after buying. */
export function planFromPurchase(input: {
  id: string;
  name: string;
  total: number;
  months: number;
  monthly?: number;
  statementDay: number;
  boughtOn: string;
  trackedSince: string;
}): InstallmentPlan {
  return {
    id: input.id,
    name: input.name,
    total: input.total,
    months: input.months,
    monthly: input.monthly ?? Math.round(input.total / input.months),
    firstStatement: firstStatementFrom(input.statementDay, input.boughtOn),
    // Bought before tracking began: it's already inside the opening balance.
    ...(input.boughtOn >= input.trackedSince ? { startDate: input.boughtOn } : {}),
  };
}
