import { nextDayOfMonth } from "./dates";
import type { CardDetails } from "./types";

export interface CardSummary {
  /** How much you currently owe (positive minor units). */
  owed: number;
  /** Credit you can still use (minor units, never below 0). */
  available: number;
  /** 0–100+ percentage of the limit in use. */
  utilization: number;
  /** Next payment due date ("YYYY-MM-DD"). */
  nextDue: string;
  /** Next statement date ("YYYY-MM-DD"). */
  nextStatement: string;
  /** Gentle health hint for utilization. */
  utilizationLevel: "calm" | "watch" | "high";
}

/** Card balance is signed: negative means you owe money; positive means you overpaid (credit). */
export function summarizeCard(balance: number, card: CardDetails, today: string): CardSummary {
  const owed = Math.max(0, -balance);
  const available = Math.max(0, card.creditLimit + balance);
  const utilization = card.creditLimit > 0 ? Math.round((owed / card.creditLimit) * 1000) / 10 : 0;
  return {
    owed,
    available,
    utilization,
    nextDue: nextDayOfMonth(card.dueDay, today),
    nextStatement: nextDayOfMonth(card.statementDay, today),
    utilizationLevel: utilization < 30 ? "calm" : utilization < 70 ? "watch" : "high",
  };
}

/**
 * Rough monthly interest if a balance is carried for a month at the given APR.
 * Real banks use average daily balance; this is a friendly estimate.
 */
export function estimateMonthlyInterest(owed: number, apr: number | undefined): number {
  if (!apr || owed <= 0) return 0;
  return Math.round((owed * apr) / 100 / 12);
}
