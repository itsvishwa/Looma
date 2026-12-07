import { addMonths, makeDate, parts } from "./dates";
import type { LoanDetails } from "./types";

type LoanTerms = Pick<LoanDetails, "principal" | "annualRate" | "rateType" | "tenureMonths">;

/** The monthly payment (EMI) for a loan, in minor units. */
export function emiFor(t: LoanTerms): number {
  const n = Math.max(1, t.tenureMonths);
  if (t.rateType === "flat") {
    const interest = (t.principal * t.annualRate * n) / 1200;
    return Math.round((t.principal + interest) / n);
  }
  const r = t.annualRate / 1200;
  if (r === 0) return Math.round(t.principal / n);
  const f = Math.pow(1 + r, n);
  return Math.round((t.principal * r * f) / (f - 1));
}

/** One month's interest. Reducing: on what's still owed. Flat: always on the original amount. */
export function monthlyInterest(outstanding: number, loan: Pick<LoanDetails, "principal" | "annualRate" | "rateType">): number {
  if (outstanding <= 0) return 0;
  if (loan.rateType === "flat") return Math.round((loan.principal * loan.annualRate) / 1200);
  return Math.round((outstanding * loan.annualRate) / 1200);
}

/** How a payment splits between interest (an expense) and paying the loan down (a transfer). */
export function splitPayment(outstanding: number, amount: number, loan: Pick<LoanDetails, "principal" | "annualRate" | "rateType">) {
  const interest = Math.min(amount, monthlyInterest(outstanding, loan));
  return { interest, principal: amount - interest };
}

export interface AmortizationRow {
  n: number;
  date: string;
  payment: number;
  interest: number;
  principal: number;
  /** Still owed after this payment. */
  balance: number;
}

/**
 * Month-by-month plan from what's owed now, paying `emi` each month starting on `firstDate`.
 * The last payment is smaller if that's all that's left.
 */
export function amortization(
  outstanding: number,
  loan: Pick<LoanDetails, "principal" | "annualRate" | "rateType">,
  emi: number,
  firstDate: string,
  max = 600,
): AmortizationRow[] {
  const rows: AmortizationRow[] = [];
  let balance = outstanding;
  for (let n = 1; balance > 0 && n <= max; n++) {
    const interest = monthlyInterest(balance, loan);
    const payment = Math.min(emi, balance + interest);
    if (payment <= interest && n > 1) break; // payment doesn't cover interest: it would never end
    const principal = payment - interest;
    balance -= principal;
    rows.push({ n, date: addMonths(firstDate, n - 1), payment, interest, principal, balance });
  }
  return rows;
}

/** First scheduled payment date on or after `date`. */
export function nextPaymentDate(loan: Pick<LoanDetails, "firstPaymentDate">, date: string): string {
  if (date <= loan.firstPaymentDate) return loan.firstPaymentDate;
  const first = parts(loan.firstPaymentDate);
  const now = parts(date);
  let months = (now.y - first.y) * 12 + (now.m - first.m);
  let d = makeDate(first.y, first.m + months, first.d);
  if (d < date) d = makeDate(first.y, first.m + ++months, first.d);
  return d;
}

/** What you'd owe on `date` if every payment so far had been made on schedule. */
export function scheduledBalance(loan: LoanTerms & Pick<LoanDetails, "firstPaymentDate" | "emi">, date: string): number {
  if (date < loan.firstPaymentDate) return loan.principal;
  const rows = amortization(loan.principal, loan, loan.emi, loan.firstPaymentDate);
  let balance = loan.principal;
  for (const r of rows) {
    if (r.date > date) break;
    balance = r.balance;
  }
  return balance;
}

/** "What if I pay X extra now?" Keeping the same EMI: months and interest saved. */
export function prepayEffect(
  outstanding: number,
  loan: Pick<LoanDetails, "principal" | "annualRate" | "rateType">,
  emi: number,
  firstDate: string,
  extra: number,
) {
  const before = amortization(outstanding, loan, emi, firstDate);
  const after = amortization(Math.max(0, outstanding - extra), loan, emi, firstDate);
  const interest = (rows: AmortizationRow[]) => rows.reduce((s, r) => s + r.interest, 0);
  return {
    monthsBefore: before.length,
    monthsAfter: after.length,
    monthsSaved: before.length - after.length,
    interestSaved: interest(before) - interest(after),
    payoffBefore: before.at(-1)?.date,
    payoffAfter: after.at(-1)?.date ?? firstDate,
  };
}

/** Total interest still to pay if you keep paying the EMI. */
export function remainingInterest(outstanding: number, loan: Pick<LoanDetails, "principal" | "annualRate" | "rateType">, emi: number, firstDate: string) {
  return amortization(outstanding, loan, emi, firstDate).reduce((s, r) => s + r.interest, 0);
}

