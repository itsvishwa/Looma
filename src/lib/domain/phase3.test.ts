import { describe, expect, it } from "vitest";
import { amortization, emiFor, nextPaymentDate, prepayEffect, scheduledBalance, splitPayment } from "./loan";
import { fdStatus, fdValueOn, maturityValue, termMonths } from "./fd";
import { goalProgress } from "./goals";
import { forecast } from "./forecast";
import { monthsBetween, netWorthHistory } from "./networth";
import { personBalance } from "./people";

describe("loans", () => {
  const loan = { principal: 1_000_000_00, annualRate: 12, rateType: "reducing" as const, tenureMonths: 12 };

  it("computes the standard EMI", () => {
    expect(emiFor(loan)).toBe(88_848_79);
    expect(emiFor({ ...loan, annualRate: 0 })).toBe(83_333_33);
    expect(emiFor({ principal: 100_000_00, annualRate: 10, rateType: "flat", tenureMonths: 12 })).toBe(9_166_67);
  });

  it("splits a payment into interest and principal", () => {
    expect(splitPayment(1_000_000_00, 88_848_79, loan)).toEqual({ interest: 10_000_00, principal: 78_848_79 });
    // Flat: interest is always on the original amount.
    const flat = { principal: 100_000_00, annualRate: 10, rateType: "flat" as const };
    expect(splitPayment(20_000_00, 9_166_67, flat).interest).toBe(833_33);
  });

  it("builds an amortization schedule that ends at zero", () => {
    const rows = amortization(loan.principal, loan, emiFor(loan), "2026-01-05");
    expect(rows).toHaveLength(12);
    expect(rows.at(-1)!.balance).toBe(0);
    expect(rows.at(-1)!.date).toBe("2026-12-05");
    expect(rows.reduce((s, r) => s + r.principal, 0)).toBe(loan.principal);
  });

  it("finds the next payment date and the on-schedule balance", () => {
    const l = { ...loan, emi: emiFor(loan), firstPaymentDate: "2026-01-31" };
    expect(nextPaymentDate(l, "2026-02-10")).toBe("2026-02-28");
    expect(nextPaymentDate(l, "2026-03-01")).toBe("2026-03-31");
    expect(nextPaymentDate(l, "2025-12-01")).toBe("2026-01-31");
    expect(scheduledBalance(l, "2026-01-15")).toBe(loan.principal);
    expect(scheduledBalance(l, "2026-02-01")).toBe(loan.principal - 78_848_79);
  });

  it("shows what a prepayment saves", () => {
    const e = prepayEffect(500_000_00, loan, 88_848_79, "2027-01-05", 200_000_00);
    expect(e.monthsSaved).toBeGreaterThan(1);
    expect(e.interestSaved).toBeGreaterThan(0);
    expect(e.monthsAfter).toBeLessThan(e.monthsBefore);
  });
});

describe("fixed deposits", () => {
  const base = { principal: 100_000_00, annualRate: 12, startDate: "2026-01-01", maturityDate: "2027-01-01" };
  it("compounds by period", () => {
    expect(maturityValue({ ...base, compounding: "quarterly" })).toBe(112_550_88);
    expect(maturityValue({ ...base, compounding: "monthly" })).toBe(112_682_50);
    expect(maturityValue({ ...base, compounding: "yearly" })).toBe(112_000_00);
    expect(maturityValue({ ...base, compounding: "maturity" })).toBe(112_000_00);
  });
  it("accrues between start and maturity, and stops at maturity", () => {
    const fd = { ...base, compounding: "maturity" as const };
    expect(fdValueOn(fd, "2025-12-01")).toBe(100_000_00);
    expect(fdValueOn(fd, "2026-07-02")).toBe(105_983_56); // 182 days of 365
    expect(fdValueOn(fd, "2030-01-01")).toBe(112_000_00);
    const s = fdStatus(fd, "2026-07-02");
    expect(s.matured).toBe(false);
    expect(s.accrued).toBe(5_983_56);
    expect(termMonths(fd)).toBe(12);
  });
});

describe("goals", () => {
  it("works out what to save per month", () => {
    const g = goalProgress({ target: 120_000_00, targetDate: "2027-05-31" }, 30_000_00, "2026-12-07");
    expect(g.monthsLeft).toBe(6);
    expect(g.perMonth).toBe(15_000_00);
    expect(g.percent).toBe(25);
    expect(goalProgress({ target: 100 }, 150, "2026-12-07").status).toBe("done");
    expect(goalProgress({ target: 100, targetDate: "2026-11-01" }, 50, "2026-12-07").status).toBe("late");
  });
});

describe("cash-flow forecast", () => {
  it("projects balances and flags the first dip below zero", () => {
    const f = forecast(
      [
        { id: "a", name: "Bank", currency: "LKR", balance: 50_000_00, rateToBase: 1 },
        { id: "u", name: "USD", currency: "USD", balance: 100_00, rateToBase: 300 },
      ],
      [
        { date: "2026-12-10", accountId: "a", amount: -65_000_00, label: "Rent", kind: "recurring" },
        { date: "2026-12-25", accountId: "a", amount: 385_000_00, label: "Salary", kind: "recurring" },
        { date: "2027-06-01", accountId: "a", amount: -1, label: "Far away", kind: "recurring" },
        { date: "2026-12-12", accountId: "zzz", amount: -1, label: "Unknown account", kind: "recurring" },
      ],
      "2026-12-07",
      30,
    );
    const bank = f.accounts.find((a) => a.id === "a")!;
    expect(bank.firstNegative).toEqual({ date: "2026-12-10", balance: -15_000_00 });
    expect(bank.lowest.balance).toBe(-15_000_00);
    expect(bank.end).toBe(370_000_00);
    expect(f.days).toHaveLength(31);
    expect(f.days[0].total).toBe(50_000_00 + 30_000_00);
    expect(f.events).toHaveLength(2);
  });
});

describe("net worth history", () => {
  it("rebuilds month-end balances, counting accounts from when they were added", () => {
    const months = monthsBetween("2026-10", "2026-12");
    expect(months).toEqual(["2026-10", "2026-11", "2026-12"]);
    const h = netWorthHistory(
      [
        { id: "bank", currency: "LKR", openingBalance: 100_000_00, openingDate: "2026-10-01", includeInNetWorth: true },
        { id: "card", currency: "LKR", openingBalance: -20_000_00, openingDate: "2026-11-15", includeInNetWorth: true },
        { id: "usd", currency: "USD", openingBalance: 10_00, openingDate: "2026-09-01", includeInNetWorth: true },
      ],
      { bank: { "2026-09": 5_000_00, "2026-11": 50_000_00 }, card: { "2026-12": -5_000_00 } },
      months,
      (c) => (c === "USD" ? 300 : 1),
    );
    expect(h.map((p) => p.netWorth)).toEqual([108_000_00, 138_000_00, 133_000_00]);
    expect(h[2].liabilities).toBe(25_000_00);
  });
});

describe("people", () => {
  it("nets lending against borrowing", () => {
    expect(personBalance([{ kind: "lend", baseAmount: 5000 }, { kind: "borrow", baseAmount: 2000 }])).toBe(3000);
  });
});
