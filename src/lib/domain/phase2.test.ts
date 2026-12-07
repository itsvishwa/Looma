import { describe, expect, it } from "vitest";
import { datesUntil, describeSchedule, nextAfterCount, occurrenceDate } from "./recurring";
import { applyRules, patternError } from "./rules";
import { budgetStatus, monthRange, shiftMonth } from "./budget";
import { cardCycle, dueDateFor, statementHistory, statementOnOrBefore } from "./statement";
import { fingerprints, guessDateFormat, guessMapping, mapRows, parseAmountCell, parseDateCell } from "./import";
import type { Budget, Rule, Schedule } from "./types";

describe("recurring schedules", () => {
  const monthly31: Schedule = { freq: "monthly", interval: 1, startDate: "2026-01-31" };
  it("keeps the original day after short months", () => {
    expect([0, 1, 2, 3].map((n) => occurrenceDate(monthly31, n))).toEqual(["2026-01-31", "2026-02-28", "2026-03-31", "2026-04-30"]);
  });
  it("handles weekly, every-N-days and yearly (leap day)", () => {
    expect(occurrenceDate({ freq: "weekly", interval: 2, startDate: "2026-12-07" }, 2)).toBe("2027-01-04");
    expect(occurrenceDate({ freq: "days", interval: 10, startDate: "2026-12-25" }, 1)).toBe("2027-01-04");
    expect(occurrenceDate({ freq: "yearly", interval: 1, startDate: "2028-02-29" }, 1)).toBe("2029-02-28");
  });
  it("ends after N times or a date", () => {
    expect(nextAfterCount({ ...monthly31, endAfter: 2 }, 2)).toBeNull();
    expect(nextAfterCount({ ...monthly31, endDate: "2026-03-15" }, 2)).toBeNull();
    expect(datesUntil(monthly31, 1, "2026-04-30")).toEqual(["2026-02-28", "2026-03-31", "2026-04-30"]);
  });
  it("describes itself in plain English", () => {
    expect(describeSchedule({ freq: "monthly", interval: 1, startDate: "2026-12-25" })).toBe("Every month on the 25th");
    expect(describeSchedule({ freq: "weekly", interval: 2, startDate: "2026-12-07", endAfter: 5 })).toBe("Every 2 weeks on Monday, 5 times");
  });
});

describe("rules", () => {
  const rule = (r: Partial<Rule>): Rule => ({ id: "r", pattern: "", match: "contains", order: 0, createdAt: "", ...r });
  const rules = [
    rule({ id: "rename", pattern: "KEELLS", renameTo: "Keells", order: 0 }),
    rule({ id: "big", pattern: "keells", categoryId: "household", minAmount: 50_000_00, order: 1 }),
    rule({ id: "groc", pattern: "keells", categoryId: "groceries", order: 2 }),
    rule({ id: "rx", pattern: "^uber\\s*(eats)?", match: "regex", categoryId: "transport", kind: "expense", order: 3 }),
  ];
  it("renames and categorises, respecting order and amount ranges", () => {
    expect(applyRules(rules, { text: "KEELLS SUPER  COLOMBO 07", kind: "expense", amount: 4_500_00 })).toEqual({
      payee: "Keells",
      categoryId: "groceries",
      ruleId: "groc",
    });
    expect(applyRules(rules, { text: "keells", kind: "expense", amount: 60_000_00 }).categoryId).toBe("household");
  });
  it("supports regex, kind filters and never touches transfers", () => {
    expect(applyRules(rules, { text: "Uber Eats", kind: "expense" }).categoryId).toBe("transport");
    expect(applyRules(rules, { text: "Uber refund", kind: "income" }).categoryId).toBeUndefined();
    expect(applyRules(rules, { text: "keells", kind: "transfer" })).toEqual({});
  });
  it("validates patterns", () => {
    expect(patternError("(", "regex")).toBeTruthy();
    expect(patternError("(", "contains")).toBeNull();
  });
});

describe("budgets", () => {
  const b: Budget = { id: "b", categoryId: "c", amount: 10_000, rollover: false, startMonth: "2026-10", createdAt: "" };
  it("warns at 80% and 100%", () => {
    expect(budgetStatus(b, "2026-12", { "2026-12": 7_000 }).level).toBe("calm");
    expect(budgetStatus(b, "2026-12", { "2026-12": 8_000 }).level).toBe("watch");
    expect(budgetStatus(b, "2026-12", { "2026-12": 12_000 })).toMatchObject({ level: "over", left: -2_000 });
  });
  it("rolls unspent and overspent money forward", () => {
    const r = { ...b, rollover: true };
    // Oct: spent 6k (4k left), Nov: spent 13k (3k over) → carried +1k.
    const s = budgetStatus(r, "2026-12", { "2026-10": 6_000, "2026-11": 13_000, "2026-12": 2_000 });
    expect(s).toMatchObject({ carried: 1_000, available: 11_000, left: 9_000 });
    expect(budgetStatus(r, "2026-10", {}).carried).toBe(0);
  });
  it("does month arithmetic across years", () => {
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
    expect(monthRange("2026-11", "2027-02")).toEqual(["2026-11", "2026-12", "2027-01", "2027-02"]);
  });
});

describe("card statements", () => {
  const info = {
    openingBalance: -20_000,
    openingDate: "2026-10-01",
    card: { creditLimit: 300_000, statementDay: 20, dueDay: 5, minPaymentPercent: 5, minPaymentFloor: 1_000 },
  };
  const postings = [
    { date: "2026-10-10", amount: -30_000 }, // charge → on the Oct 20 statement
    { date: "2026-11-03", amount: 50_000 }, // pays the Oct statement in full
    { date: "2026-11-15", amount: -40_000 }, // on the Nov 20 statement
    { date: "2026-11-25", amount: -8_000 }, // after Nov 20: unbilled until Dec 20
    { date: "2026-12-01", amount: 10_000 }, // partial payment of the Nov statement
  ];
  it("finds statement and due dates", () => {
    expect(statementOnOrBefore(20, "2026-12-07")).toBe("2026-11-20");
    expect(statementOnOrBefore(20, "2026-12-20")).toBe("2026-12-20");
    expect(dueDateFor("2026-11-20", 5)).toBe("2026-12-05");
    expect(dueDateFor("2026-11-05", 25)).toBe("2026-11-25");
  });
  it("tracks what's billed, paid, left, the minimum and unbilled spending", () => {
    const c = cardCycle(info, postings, "2026-12-03");
    expect(c.current).toMatchObject({ date: "2026-11-20", dueDate: "2026-12-05", balance: 40_000, paid: 10_000, remaining: 30_000, minimum: 2_000, minimumRemaining: 0, status: "due" });
    expect(c.unbilled).toBe(8_000);
    expect(c.nextStatementDate).toBe("2026-12-20");
    expect(cardCycle(info, postings, "2026-12-07").current.status).toBe("partly-paid-late");
  });
  it("lists past statements", () => {
    const h = statementHistory(info, postings, "2026-12-07");
    expect(h.map((s) => [s.date, s.balance, s.status])).toEqual([
      ["2026-11-20", 40_000, "partly-paid-late"],
      ["2026-10-20", 50_000, "paid"],
    ]);
  });
});

describe("statement import", () => {
  it("reads common date styles", () => {
    expect(parseDateCell("2026-12-03", "DMY")).toBe("2026-12-03");
    expect(parseDateCell("03/12/2026", "DMY")).toBe("2026-12-03");
    expect(parseDateCell("12/03/2026", "MDY")).toBe("2026-12-03");
    expect(parseDateCell("03-Dec-26", "MDY")).toBe("2026-12-03");
    expect(parseDateCell("Dec 3, 2026", "DMY")).toBe("2026-12-03");
    expect(parseDateCell("2026-12-03 14:22:01", "DMY")).toBe("2026-12-03");
    expect(parseDateCell("31/02/2026", "DMY")).toBeNull();
    expect(guessDateFormat(["03/12/2026", "25/11/2026"])).toBe("DMY");
    expect(guessDateFormat(["12/03/2026", "11/25/2026"])).toBe("MDY");
  });
  it("reads amounts in many shapes", () => {
    expect(parseAmountCell("1,234.50", "LKR")).toBe(123_450);
    expect(parseAmountCell("(1,234.50)", "LKR")).toBe(-123_450);
    expect(parseAmountCell("1,234.50-", "LKR")).toBe(-123_450);
    expect(parseAmountCell("Rs. 1,234.50 DR", "LKR")).toBe(-123_450);
    expect(parseAmountCell("500.00 CR", "LKR")).toBe(50_000);
    expect(parseAmountCell("1.234,50", "EUR")).toBe(123_450);
    expect(parseAmountCell("12,50", "EUR")).toBe(1_250);
    expect(parseAmountCell("-$15.49", "USD")).toBe(-1_549);
    expect(parseAmountCell("", "USD")).toBeNull();
    expect(parseAmountCell("abc", "USD")).toBeNull();
  });
  it("finds the header and columns, then maps rows", () => {
    const grid = [
      ["Commercial Bank", "", "", "", ""],
      ["Account statement", "", "", "", ""],
      ["Txn Date", "Value Date", "Description", "Debit", "Credit", "Balance"],
      ["03/12/2026", "03/12/2026", "KEELLS SUPER", "4,500.00", "", "100,000.00"],
      ["25/11/2026", "25/11/2026", "SALARY", "", "385,000.00", "104,500.00"],
      ["", "", "", "", "", ""],
      ["Total", "", "", "4,500.00", "385,000.00", ""],
    ];
    const m = guessMapping(grid);
    expect(m).toMatchObject({ headerRow: 2, dateCol: 0, descCol: 2, amountMode: "split", debitCol: 3, creditCol: 4, dateFormat: "DMY" });
    const rows = mapRows(grid, m, "LKR");
    expect(rows.map((r) => [r.date, r.description, r.amount])).toEqual([
      ["2026-12-03", "KEELLS SUPER", -450_000],
      ["2026-11-25", "SALARY", 38_500_000],
    ]);
  });
  it("gives identical rows in one file different fingerprints", () => {
    const f = fingerprints("acc", [
      { date: "2026-12-03", amount: -95_000, description: "Barista" },
      { date: "2026-12-03", amount: -95_000, description: "BARISTA " },
    ]);
    expect(f[0]).not.toBe(f[1]);
    expect(f[1].endsWith("#2")).toBe(true);
  });
});

describe("csv", async () => {
  const { parseCsv } = await import("./import");
  it("handles quotes, delimiters and line endings", () => {
    expect(parseCsv('Date,Desc,Amount\r\n2026-12-03,"Keells, Colombo",-4500\n2026-12-04,"Say ""hi""",10')).toEqual([
      ["Date", "Desc", "Amount"],
      ["2026-12-03", "Keells, Colombo", "-4500"],
      ["2026-12-04", 'Say "hi"', "10"],
    ]);
    expect(parseCsv("Date;Desc;Amount\n03.12.2026;Café;-4,50")[1]).toEqual(["03.12.2026", "Café", "-4,50"]);
  });
});
