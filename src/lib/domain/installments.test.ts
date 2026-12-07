import { describe, expect, it } from "vitest";
import { cardCycle, statementFor, type CardAccountInfo } from "./statement";
import { planFromPurchase, planFromRemaining, planStatus, unbilledOn } from "./installments";
import type { CardDetails } from "./types";

// The case that prompted this: Rs 380,660 owed, but the statement only asks for Rs 55,865,
// because a phone is being paid off at Rs 36,083 a month (9 installments still to come).
const base: CardDetails = { creditLimit: 500_000_00, statementDay: 25, dueDay: 15 };

describe("installment plans", () => {
  const phone = planFromRemaining({ id: "p", name: "Phone", monthly: 36_083_00, left: 9, exactTotal: 324_795_00, statementDay: 25, asOf: "2026-12-07" });

  it("starts billing on the statement after the balance date, last installment takes the rounding", () => {
    expect(phone.firstStatement).toBe("2026-12-25");
    expect(unbilledOn(phone, 25, "2026-11-25")).toBe(324_795_00);
    expect(unbilledOn(phone, 25, "2026-12-25")).toBe(324_795_00 - 36_083_00);
    expect(unbilledOn(phone, 25, "2027-07-25")).toBe(324_795_00 - 8 * 36_083_00);
    expect(unbilledOn(phone, 25, "2027-08-25")).toBe(0);
    const s = planStatus(phone, 25, "2027-07-30");
    expect(s.left).toBe(1);
    expect(s.next).toEqual({ date: "2027-08-25", amount: 324_795_00 - 8 * 36_083_00 });
  });

  it("bills only the statement part of what's owed", () => {
    const card = { ...base, installments: [phone] };
    const info: CardAccountInfo = { openingBalance: -380_660_00, openingDate: "2026-12-07", card };
    // Latest statement (Nov 25, due Dec 15) is still ahead of its due date when tracking starts.
    const cycle = cardCycle(info, [], "2026-12-07");
    expect(cycle.current.balance).toBe(55_865_00);
    expect(cycle.current.status).toBe("due");
    // Next statement: no new spending yet, so just the next installment.
    expect(cycle.unbilled).toBe(36_083_00);

    // Pay the Nov statement, spend 10,000, then the Dec statement = 10,000 + one installment.
    const postings = [
      { date: "2026-12-10", amount: 55_865_00 },
      { date: "2026-12-12", amount: -10_000_00 },
    ];
    const dec = statementFor(info, postings, "2026-12-25", "2026-12-26");
    expect(dec.balance).toBe(10_000_00 + 36_083_00);
  });

  it("a new purchase on installments adds one installment to the next bill, not its full price", () => {
    const tv = planFromPurchase({ id: "t", name: "TV", total: 120_000_00, months: 12, statementDay: 25, boughtOn: "2027-01-03", trackedSince: "2026-12-07" });
    expect(tv.monthly).toBe(10_000_00);
    expect(tv.firstStatement).toBe("2027-01-25");
    expect(unbilledOn(tv, 25, "2026-12-25")).toBe(0); // not bought yet
    const card = { ...base, installments: [tv] };
    const info: CardAccountInfo = { openingBalance: 0, openingDate: "2026-12-07", card };
    const postings = [{ date: "2027-01-03", amount: -120_000_00 }];
    expect(cardCycle(info, postings, "2027-01-10").unbilled).toBe(10_000_00);
    expect(statementFor(info, postings, "2027-01-25", "2027-01-26").balance).toBe(10_000_00);
  });

  it("settling early bills the rest at once", () => {
    const tv = { ...planFromPurchase({ id: "t", name: "TV", total: 120_000_00, months: 12, statementDay: 25, boughtOn: "2027-01-03", trackedSince: "2026-12-07" }), closedOn: "2027-03-01" };
    expect(unbilledOn(tv, 25, "2027-02-25")).toBe(100_000_00);
    expect(unbilledOn(tv, 25, "2027-03-25")).toBe(0);
    expect(planStatus(tv, 25, "2027-03-02").done).toBe(true);
  });
});
