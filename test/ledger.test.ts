import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { MongoMemoryServer } from "mongodb-memory-server";
import { MongoClient } from "mongodb";
import { __setTestDb } from "@/lib/server/db";
import { accountsWithBalances, createAccount } from "@/lib/server/accounts";
import { createTransaction, incomeExpense, listTransactions, recentPayees, spendByCategory, updateTransaction } from "@/lib/server/transactions";
import { listCategories, seedDefaultCategories } from "@/lib/server/categories";
import { snapshot } from "@/lib/domain/summary";

// No network in tests: fake the FX API.
vi.stubGlobal(
  "fetch",
  vi.fn(async () => new Response(JSON.stringify({ result: "success", rates: { USD: 1, LKR: 300, EUR: 0.9 } }))),
);

let mongo: MongoMemoryServer;
let client: MongoClient;
const settings = { baseCurrency: "LKR", fxOverrides: {} as Record<string, number> };

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  client = new MongoClient(mongo.getUri());
  __setTestDb(client, "looma-test");
  await seedDefaultCategories();
});

afterAll(async () => {
  await client.close();
  await mongo.stop();
});

describe("ledger end to end", () => {
  it("tracks balances across bank, card, transfers and currencies", async () => {
    const base = { openingDate: "2026-12-01", color: "#7FA99B", includeInNetWorth: true, card: undefined, institution: undefined };
    const bank = await createAccount({ ...base, name: "Salary", type: "bank", currency: "LKR", openingBalance: 500_000_00 });
    const card = await createAccount({
      ...base,
      name: "Visa",
      type: "credit_card",
      currency: "LKR",
      openingBalance: -20_000_00,
      card: { creditLimit: 200_000_00, statementDay: 20, dueDay: 5, apr: 24 },
    });
    const usd = await createAccount({ ...base, name: "Wise USD", type: "bank", currency: "USD", openingBalance: 100_00 });

    const cats = await listCategories();
    const groceries = cats.find((c) => c.name === "Groceries")!;
    const salary = cats.find((c) => c.name === "Salary")!;

    await createTransaction({ kind: "expense", date: "2026-12-03", accountId: card, amount: 15_000_00, categoryId: groceries.id, payee: "Keells" }, settings);
    await createTransaction({ kind: "income", date: "2026-12-04", accountId: bank, amount: 300_000_00, categoryId: salary.id, payee: "Employer" }, settings);
    // Pay the card: a transfer, not spending.
    await createTransaction({ kind: "transfer", date: "2026-12-05", accountId: bank, amount: 35_000_00, toAccountId: card }, settings);
    // Move USD → LKR at the bank's real rate.
    await createTransaction({ kind: "transfer", date: "2026-12-06", accountId: usd, amount: 50_00, toAccountId: bank, toAmount: 14_900_00 }, settings);
    // USD expense converts to base at the stored rate.
    await createTransaction({ kind: "expense", date: "2026-12-06", accountId: usd, amount: 10_00, payee: "GitHub" }, settings);

    const { accounts, missingRates } = await accountsWithBalances(settings);
    expect(missingRates).toEqual([]);
    const byName = Object.fromEntries(accounts.map((a) => [a.name, a]));
    expect(byName.Salary.balance).toBe(500_000_00 + 300_000_00 - 35_000_00 + 14_900_00);
    expect(byName.Visa.balance).toBe(0);
    expect(byName["Wise USD"].balance).toBe(40_00);
    expect(byName["Wise USD"].balanceBase).toBe(12_000_00);

    const snap = snapshot(accounts);
    expect(snap.cardDebt).toBe(0);
    expect(snap.netWorth).toBe(779_900_00 + 12_000_00);

    // Spending counts the card purchase and USD expense (in base), never the card payment.
    const ie = await incomeExpense("2026-12-01", "2026-12-31");
    expect(ie).toEqual({ income: 300_000_00, expense: 15_000_00 + 3_000_00 });
    const spend = await spendByCategory("2026-12-01", "2026-12-31");
    expect(spend[0]).toEqual({ categoryId: groceries.id, total: 15_000_00 });

    const payees = await recentPayees();
    expect(payees.map((p) => p.payee)).toEqual(["GitHub", "Employer", "Keells"]);

    const { items } = await listTransactions({ accountId: card });
    expect(items).toHaveLength(2);

    // Editing a transaction re-computes its effect.
    const keells = (await listTransactions({ q: "keells" })).items[0];
    await updateTransaction(keells.id, { kind: "expense", date: keells.date, accountId: card, amount: 5_000_00, categoryId: groceries.id, payee: "Keells" }, settings);
    const after = await accountsWithBalances(settings);
    expect(after.accounts.find((a) => a.id === card)!.balance).toBe(10_000_00);
  });

  it("rejects bad input with friendly errors", async () => {
    await expect(
      createTransaction({ kind: "expense", date: "2026-12-06", accountId: "nope", amount: 1 }, settings),
    ).rejects.toThrow("Please choose an account.");
  });
});
