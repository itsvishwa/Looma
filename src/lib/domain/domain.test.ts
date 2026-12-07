import { describe, expect, it } from "vitest";
import { computeBalances, postingsFor } from "./postings";
import { summarizeCard, estimateMonthlyInterest } from "./card";
import { addDays, daysBetween, isIsoDate, makeDate, nextDayOfMonth, relativeDays } from "./dates";
import { rateBetween, valueInBase } from "./fx";
import { snapshot } from "./summary";
import type { AccountWithBalance } from "./types";

describe("postings", () => {
  it("expense lowers balance, income raises it", () => {
    expect(postingsFor({ kind: "expense", accountId: "a", amount: 500 })).toEqual([{ accountId: "a", amount: -500 }]);
    expect(postingsFor({ kind: "income", accountId: "a", amount: 500 })).toEqual([{ accountId: "a", amount: 500 }]);
  });

  it("transfers move money between two accounts, possibly across currencies", () => {
    expect(postingsFor({ kind: "transfer", accountId: "usd", amount: 100_00, toAccountId: "lkr", toAmount: 30_000_00 })).toEqual([
      { accountId: "usd", amount: -100_00 },
      { accountId: "lkr", amount: 30_000_00 },
    ]);
  });

  it("rejects transfers to the same account", () => {
    expect(() => postingsFor({ kind: "transfer", accountId: "a", amount: 1, toAccountId: "a" })).toThrow();
  });

  it("card purchase then bill payment nets out correctly", () => {
    const p = [
      ...postingsFor({ kind: "expense", accountId: "card", amount: 20_000 }),
      ...postingsFor({ kind: "transfer", accountId: "bank", amount: 20_000, toAccountId: "card" }),
    ];
    expect(computeBalances({ bank: 100_000, card: 0 }, p)).toEqual({ bank: 80_000, card: 0 });
  });

  it("adjustments are signed", () => {
    expect(postingsFor({ kind: "adjustment", accountId: "a", amount: -42 })).toEqual([{ accountId: "a", amount: -42 }]);
  });
});

describe("dates", () => {
  it("validates and clamps", () => {
    expect(isIsoDate("2026-02-29")).toBe(false);
    expect(isIsoDate("2028-02-29")).toBe(true);
    expect(makeDate(2026, 2, 31)).toBe("2026-02-28");
    expect(makeDate(2026, 13, 5)).toBe("2027-01-05");
  });

  it("finds the next day of month", () => {
    expect(nextDayOfMonth(15, "2026-12-07")).toBe("2026-12-15");
    expect(nextDayOfMonth(5, "2026-12-07")).toBe("2027-01-05");
    expect(nextDayOfMonth(7, "2026-12-07")).toBe("2026-12-07");
    expect(nextDayOfMonth(31, "2027-02-10")).toBe("2027-02-28");
  });

  it("does day arithmetic", () => {
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(daysBetween("2026-12-07", "2026-12-19")).toBe(12);
    expect(relativeDays("2026-12-19", "2026-12-07")).toBe("in 12 days");
  });
});

describe("credit card", () => {
  const card = { creditLimit: 100_000_00, statementDay: 20, dueDay: 5, apr: 24 };
  it("summarizes owed, available and utilization", () => {
    const s = summarizeCard(-45_000_00, card, "2026-12-07");
    expect(s.owed).toBe(45_000_00);
    expect(s.available).toBe(55_000_00);
    expect(s.utilization).toBe(45);
    expect(s.utilizationLevel).toBe("watch");
    expect(s.nextDue).toBe("2027-01-05");
    expect(s.nextStatement).toBe("2026-12-20");
  });
  it("treats overpayment as zero owed", () => {
    expect(summarizeCard(500, card, "2026-12-07").owed).toBe(0);
  });
  it("estimates monthly interest", () => {
    expect(estimateMonthlyInterest(100_000_00, 24)).toBe(2_000_00);
    expect(estimateMonthlyInterest(100, undefined)).toBe(0);
  });
});

describe("fx", () => {
  const table = { base: "LKR", usdRates: { USD: 1, LKR: 300, EUR: 0.9 }, overrides: {} };
  it("converts via USD cross rates", () => {
    expect(valueInBase("USD", table)).toBe(300);
    expect(rateBetween("EUR", "LKR", table)).toBeCloseTo(333.333, 2);
    expect(rateBetween("LKR", "LKR", table)).toBe(1);
    expect(rateBetween("XYZ", "LKR", table)).toBeNull();
  });
  it("prefers manual overrides", () => {
    expect(valueInBase("USD", { ...table, overrides: { USD: 305 } })).toBe(305);
    expect(rateBetween("XYZ", "LKR", { ...table, overrides: { XYZ: 2 } })).toBe(2);
  });
});

describe("snapshot", () => {
  const acc = (p: Partial<AccountWithBalance>): AccountWithBalance =>
    ({ id: "x", name: "x", type: "bank", currency: "LKR", openingBalance: 0, openingDate: "2026-01-01", color: "", includeInNetWorth: true, archived: false, createdAt: "", balance: 0, balanceBase: 0, ...p }) as AccountWithBalance;
  it("computes net worth, cash and card debt", () => {
    const s = snapshot([
      acc({ type: "bank", balanceBase: 500_000 }),
      acc({ type: "cash", balanceBase: 10_000 }),
      acc({ type: "credit_card", balanceBase: -120_000 }),
      acc({ type: "bank", balanceBase: 999, archived: true }),
    ]);
    expect(s).toEqual({ netWorth: 390_000, cashAvailable: 510_000, cardDebt: 120_000, assets: 510_000, liabilities: 120_000 });
  });
});

import { defaultAccountFor } from "./defaults";
describe("quick-add defaults", () => {
  const accs = [
    { id: "card", type: "credit_card" },
    { id: "bank", type: "bank" },
    { id: "usd", type: "bank" },
  ];
  it("uses the last account for that kind", () => {
    expect(defaultAccountFor("expense", accs, { expense: "card", transfer: "usd" })).toBe("card");
  });
  it("never defaults income to a credit card", () => {
    expect(defaultAccountFor("income", accs, { income: "card" })).toBe("bank");
    expect(defaultAccountFor("income", accs, {})).toBe("bank");
  });
  it("avoids the destination of a transfer", () => {
    expect(defaultAccountFor("transfer", accs, {}, "bank")).toBe("usd");
  });
});
