import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { MongoMemoryServer } from "mongodb-memory-server";
import { MongoClient } from "mongodb";
import { __setTestDb } from "@/lib/server/db";
import { accountsWithBalances, createAccount, getAccount } from "@/lib/server/accounts";
import { createTransaction, listTransactions, loanInterestPaid, personBalances } from "@/lib/server/transactions";
import { seedDefaultCategories } from "@/lib/server/categories";
import { createLoanPayment, loanOutstandingOn } from "@/lib/server/loans";
import { closeFd, renewFd } from "@/lib/server/fds";
import { findOrCreatePerson, removePerson } from "@/lib/server/people";
import { createRecurring, processDueRecurring } from "@/lib/server/recurring";
import { buildForecast } from "@/lib/server/forecast";
import { netWorthSeries } from "@/lib/server/networth";
import { emiFor } from "@/lib/domain/loan";

vi.stubGlobal(
  "fetch",
  vi.fn(async () => new Response(JSON.stringify({ result: "success", rates: { USD: 1, LKR: 300 } }))),
);

let mongo: MongoMemoryServer;
let client: MongoClient;
const settings = { baseCurrency: "LKR", fxOverrides: {} as Record<string, number> } as Parameters<typeof processDueRecurring>[0];
const base = { color: "#7FA99B", includeInNetWorth: true, card: undefined, institution: undefined };

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  client = new MongoClient(mongo.getUri());
  __setTestDb(client, "looma-phase3-test");
  await seedDefaultCategories();
});
afterAll(async () => {
  await client.close();
  await mongo.stop();
});

async function ctxFor(today: string) {
  const { accounts } = await accountsWithBalances(settings, { includeArchived: true });
  return {
    today,
    settings,
    accounts: accounts.filter((a) => !a.archived),
    allAccounts: accounts,
    accountsById: Object.fromEntries(accounts.map((a) => [a.id, a])),
  };
}

describe("loans", () => {
  it("splits each payment into interest (an expense) and principal (a transfer)", async () => {
    const bank = await createAccount({ ...base, name: "Bank", type: "bank", currency: "LKR", openingBalance: 2_000_000_00, openingDate: "2026-01-01" });
    const terms = { principal: 1_000_000_00, annualRate: 12, rateType: "reducing" as const, tenureMonths: 12 };
    const loan = await createAccount({
      ...base,
      name: "Car loan",
      type: "loan",
      currency: "LKR",
      openingBalance: -1_000_000_00,
      openingDate: "2026-01-01",
      loan: { ...terms, firstPaymentDate: "2026-02-05", emi: emiFor(terms), payFromAccountId: bank },
    });
    const split = await createLoanPayment({ fromAccountId: bank, loanAccountId: loan, date: "2026-02-05", amount: 88_848_79 }, settings);
    expect(split).toEqual({ interest: 10_000_00, principal: 78_848_79 });
    expect(await loanOutstandingOn(loan, "2026-02-05")).toBe(921_151_21);
    expect(await loanInterestPaid(loan)).toBe(10_000_00);

    // A repeating payment into the loan is split the same way, and only once per date.
    await createRecurring(
      { kind: "transfer", accountId: bank, toAccountId: loan, amount: 88_848_79, payee: "Car loan EMI", schedule: { freq: "monthly", interval: 1, startDate: "2026-03-05" }, mode: "auto" },
      "2026-03-01",
      { backfill: false },
    );
    await Promise.all([processDueRecurring(settings, "2026-04-10"), processDueRecurring(settings, "2026-04-10")]);
    expect(await loanInterestPaid(loan)).toBe(10_000_00 + 9_211_51 + 8_415_14);
    const loanTx = await listTransactions({ accountId: loan }, { limit: 10 });
    expect(loanTx.items.filter((t) => t.kind === "transfer")).toHaveLength(3);

    const ctx = await ctxFor("2026-04-10");
    const f = await buildForecast(ctx, 60);
    // Covered by the repeating item: shows once per month, not twice.
    expect(f.events.filter((e) => e.accountId === bank && e.date === "2026-05-05")).toHaveLength(1);
  });
});

describe("fixed deposits", () => {
  it("closes at maturity: interest in, everything out to the payout account, archived; double taps do nothing", async () => {
    const bank = await createAccount({ ...base, name: "FD payout", type: "bank", currency: "LKR", openingBalance: 0, openingDate: "2026-01-01" });
    const fd = await createAccount({
      ...base,
      name: "1-year FD",
      type: "fixed_deposit",
      currency: "LKR",
      openingBalance: 100_000_00,
      openingDate: "2026-01-01",
      fd: { principal: 100_000_00, annualRate: 12, compounding: "maturity", startDate: "2026-01-01", maturityDate: "2027-01-01", payoutAccountId: bank, autoRenew: false },
    });
    await Promise.all([closeFd(fd, bank, settings), closeFd(fd, bank, settings)]);
    const { accounts } = await accountsWithBalances(settings, { includeArchived: true });
    expect(accounts.find((a) => a.id === bank)!.balance).toBe(112_000_00);
    expect(accounts.find((a) => a.id === fd)!.balance).toBe(0);
    expect((await getAccount(fd))!.archived).toBe(true);
  });

  it("renews for the same term with the interest added", async () => {
    const fd = await createAccount({
      ...base,
      name: "Rolling FD",
      type: "fixed_deposit",
      currency: "LKR",
      openingBalance: 100_000_00,
      openingDate: "2026-01-01",
      fd: { principal: 100_000_00, annualRate: 12, compounding: "maturity", startDate: "2026-01-01", maturityDate: "2026-07-01", autoRenew: true },
    });
    await renewFd(fd, settings, 10);
    const acc = await getAccount(fd);
    expect(acc!.fd).toMatchObject({ startDate: "2026-07-01", maturityDate: "2027-01-01", annualRate: 10 });
    expect(acc!.fd!.principal).toBe(105_950_68);
  });
});

describe("people", () => {
  it("keeps a running balance, and lending isn't spending", async () => {
    const wallet = await createAccount({ ...base, name: "Wallet", type: "cash", currency: "LKR", openingBalance: 50_000_00, openingDate: "2026-01-01" });
    const asha = await findOrCreatePerson("Asha");
    expect(await findOrCreatePerson("  asha ")).toBe(asha);
    await createTransaction({ kind: "lend", personId: asha, personRole: "lent", accountId: wallet, amount: 10_000_00, date: "2026-03-01" }, settings);
    await createTransaction({ kind: "borrow", personId: asha, personRole: "got-back", accountId: wallet, amount: 4_000_00, date: "2026-03-09" }, settings);
    expect((await personBalances())[asha]).toBe(6_000_00);
    await expect(
      createTransaction({ kind: "lend", personId: asha, personRole: "borrowed", accountId: wallet, amount: 1, date: "2026-03-01" }, settings),
    ).rejects.toThrow();
    expect(await removePerson(asha)).toBe("archived");
  });
});

describe("net worth history", () => {
  it("ends on today's net worth", async () => {
    const ctx = await ctxFor("2027-01-15");
    const series = await netWorthSeries(ctx, 6);
    const today = ctx.accounts.filter((a) => a.includeInNetWorth).reduce((s, a) => s + a.balanceBase, 0);
    expect(series.at(-1)!.month).toBe("2027-01");
    expect(series.at(-1)!.netWorth).toBe(today);
    expect(series).toHaveLength(6);
  });
});
