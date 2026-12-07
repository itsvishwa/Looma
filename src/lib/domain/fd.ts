import { addMonths, daysBetween, parts } from "./dates";
import type { FdDetails } from "./types";

const PERIOD_MONTHS = { monthly: 1, quarterly: 3, yearly: 12 } as const;

function fullMonths(from: string, to: string): number {
  const a = parts(from);
  const b = parts(to);
  let m = (b.y - a.y) * 12 + (b.m - a.m);
  if (b.d < a.d) m--;
  return Math.max(0, m);
}

/**
 * What the deposit is worth on `date` (capped at maturity), in minor units.
 * Compounding deposits add interest every period; between periods interest builds up simply.
 * "At maturity" deposits earn simple interest for the whole term.
 */
export function fdValueOn(fd: Pick<FdDetails, "principal" | "annualRate" | "compounding" | "startDate" | "maturityDate">, date: string): number {
  const end = date > fd.maturityDate ? fd.maturityDate : date;
  if (end <= fd.startDate) return fd.principal;
  const r = fd.annualRate / 100;
  if (fd.compounding === "maturity") {
    return Math.round(fd.principal * (1 + (r * daysBetween(fd.startDate, end)) / 365));
  }
  const step = PERIOD_MONTHS[fd.compounding];
  const periods = Math.floor(fullMonths(fd.startDate, end) / step);
  const compounded = fd.principal * Math.pow(1 + (r * step) / 12, periods);
  const lastCompounding = addMonths(fd.startDate, periods * step);
  const rest = daysBetween(lastCompounding, end);
  return Math.round(compounded * (1 + (r * rest) / 365));
}

export function maturityValue(fd: Pick<FdDetails, "principal" | "annualRate" | "compounding" | "startDate" | "maturityDate">): number {
  return fdValueOn(fd, fd.maturityDate);
}

export function fdStatus(fd: Pick<FdDetails, "principal" | "annualRate" | "compounding" | "startDate" | "maturityDate">, today: string) {
  const value = fdValueOn(fd, today);
  const total = Math.max(1, daysBetween(fd.startDate, fd.maturityDate));
  const elapsed = Math.min(total, Math.max(0, daysBetween(fd.startDate, today)));
  return {
    accrued: value - fd.principal,
    valueToday: value,
    maturityValue: maturityValue(fd),
    daysLeft: Math.max(0, daysBetween(today, fd.maturityDate)),
    progress: Math.round((elapsed / total) * 100),
    matured: today >= fd.maturityDate,
  };
}

/** Term length in whole months (used to renew for the same term). */
export function termMonths(fd: Pick<FdDetails, "startDate" | "maturityDate">): number {
  return Math.max(1, fullMonths(fd.startDate, fd.maturityDate));
}
