import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { MongoMemoryServer } from "mongodb-memory-server";
import { MongoClient } from "mongodb";
import { __setTestDb } from "@/lib/server/db";
import { accountsWithBalances, createAccount, getAccount, updateAccount } from "@/lib/server/accounts";
import { createTransaction } from "@/lib/server/transactions";
import { seedDefaultCategories } from "@/lib/server/categories";
import { addInstallmentPlan, cardStatements, removeInstallmentPlan, settleInstallmentPlan } from "@/lib/server/cards";
import { planFromPurchase, planFromRemaining } from "@/lib/domain/installments";

vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ result: "success", rates: { USD: 1, LKR: 300 } }))));
vi.mock("server-only", () => ({}));

let mongo: MongoMemoryServer;
let client: MongoClient;
const settings = { baseCurrency: "LKR", fxOverrides: {} as Record<string, number> } as Parameters<typeof accountsWithBalances>[0];

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  client = new MongoClient(mongo.getUri());
  __setTestDb(client, "looma-installments-test");
  await seedDefaultCategories();
});
afterAll(async () => {
  await client.close();
  await mongo.stop();
});

async function card(id: string) {
  const { accounts } = await accountsWithBalances(settings, { includeArchived: true });
  return accounts.find((a) => a.id === id)!;
}

describe("credit card with an installment plan", () => {
  it("bills only this month's installment, and keeps plans through edits", async () => {
    const phone = planFromRemaining({ id: "phone", name: "Phone", monthly: 36_083_00, left: 9, exactTotal: 324_795_00, statementDay: 25, asOf: "2026-12-07" });
    const details = { creditLimit: 500_000_00, statementDay: 25, dueDay: 15, installments: [phone] };
    const id = await createAccount({
      type: "credit_card", name: "Visa", currency: "LKR", openingBalance: -380_660_00, openingDate: "2026-12-07",
      color: "#7FA99B", includeInNetWorth: true, institution: undefined, card: details,
    });
    const bank = await createAccount({
      type: "bank", name: "Bank", currency: "LKR", openingBalance: 1_000_000_00, openingDate: "2026-12-01",
      color: "#7FA99B", includeInNetWorth: true, institution: undefined, card: undefined,
    });

    let s = await cardStatements(await card(id), "2026-12-07");
    expect(s!.cycle.current.balance).toBe(55_865_00);
    expect(s!.cycle.unbilled).toBe(36_083_00);
    expect((await card(id)).balance).toBe(-380_660_00); // still owed in full

    // Pay the statement and spend a little: the December bill is that spending plus one installment.
    await createTransaction({ kind: "transfer", date: "2026-12-10", accountId: bank, toAccountId: id, amount: 55_865_00 }, settings);
    await createTransaction({ kind: "expense", date: "2026-12-12", accountId: id, amount: 10_000_00, payee: "Groceries" }, settings);
    s = await cardStatements(await card(id), "2026-12-11");
    expect(s!.cycle.current.status).toBe("paid"); // the November bill, paid in full
    s = await cardStatements(await card(id), "2026-12-26");
    expect(s!.cycle.current.balance).toBe(46_083_00);

    // Editing the card (the form rebuilds card details) must not lose the plan; the action copies it over.
    const existing = await getAccount(id);
    await updateAccount(id, { card: { creditLimit: 600_000_00, statementDay: 25, dueDay: 15, installments: existing!.card!.installments } });
    expect((await getAccount(id))!.card!.installments).toHaveLength(1);

    // A TV bought on 12 months: only 10,000 lands on the next bill.
    await createTransaction({ kind: "expense", date: "2027-01-03", accountId: id, amount: 120_000_00, payee: "TV" }, settings);
    await addInstallmentPlan(id, planFromPurchase({ id: "tv", name: "TV", total: 120_000_00, months: 12, statementDay: 25, boughtOn: "2027-01-03", trackedSince: "2026-12-07" }));
    s = await cardStatements(await card(id), "2027-01-05");
    expect(s!.cycle.unbilled).toBe(10_000_00 + 36_083_00);

    // Settling the TV early puts the rest on the next statement.
    await settleInstallmentPlan(id, "tv", "2027-01-05");
    s = await cardStatements(await card(id), "2027-01-05");
    expect(s!.cycle.unbilled).toBe(120_000_00 + 36_083_00);

    await removeInstallmentPlan(id, "tv");
    expect((await getAccount(id))!.card!.installments!.map((p) => p.id)).toEqual(["phone"]);
  });
});
