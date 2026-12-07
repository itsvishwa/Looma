import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { MongoMemoryServer } from "mongodb-memory-server";
import { MongoClient } from "mongodb";
import { __setTestDb } from "@/lib/server/db";
import { createAccount } from "@/lib/server/accounts";
import { createTransaction, existingFingerprints, listTransactions } from "@/lib/server/transactions";
import { listCategories, seedDefaultCategories } from "@/lib/server/categories";
import { createRecurring, getRecurring, processDueRecurring, resolveOccurrence, waitingForConfirmation } from "@/lib/server/recurring";
import { createBatch, undoBatch } from "@/lib/server/imports";
import { budgetOverview, upsertBudget } from "@/lib/server/budgets";
import { fingerprints } from "@/lib/domain/import";

vi.stubGlobal(
  "fetch",
  vi.fn(async () => new Response(JSON.stringify({ result: "success", rates: { USD: 1, LKR: 300 } }))),
);

let mongo: MongoMemoryServer;
let client: MongoClient;
const settings = { baseCurrency: "LKR", fxOverrides: {} as Record<string, number> } as Parameters<typeof processDueRecurring>[0];
const base = { openingDate: "2026-10-01", color: "#7FA99B", includeInNetWorth: true, card: undefined, institution: undefined };

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  client = new MongoClient(mongo.getUri());
  __setTestDb(client, "looma-automation-test");
  await seedDefaultCategories();
});

afterAll(async () => {
  await client.close();
  await mongo.stop();
});

describe("repeating items", () => {
  it("catches up missed dates exactly once, even when two requests race", async () => {
    const bank = await createAccount({ ...base, name: "Bank", type: "bank", currency: "LKR", openingBalance: 100_000_00 });
    const id = await createRecurring(
      { kind: "expense", accountId: bank, amount: 1_500_00, payee: "Netflix", schedule: { freq: "monthly", interval: 1, startDate: "2026-10-15" }, mode: "auto" },
      "2026-10-01",
      { backfill: false },
    );
    // Two page loads at once, after being away for two months.
    await Promise.all([processDueRecurring(settings, "2026-12-07"), processDueRecurring(settings, "2026-12-07")]);
    await processDueRecurring(settings, "2026-12-07");
    const { items } = await listTransactions({ recurringId: id }, { limit: 10 });
    expect(items.map((t) => t.date).sort()).toEqual(["2026-10-15", "2026-11-15"]);
    expect((await getRecurring(id))?.nextDate).toBe("2026-12-15");
  });

  it("waits for an OK in ask-first mode, and can take a different amount or be skipped", async () => {
    const bank = await createAccount({ ...base, name: "Bills", type: "bank", currency: "LKR", openingBalance: 50_000_00 });
    const id = await createRecurring(
      { kind: "expense", accountId: bank, amount: 4_000_00, payee: "Electricity", schedule: { freq: "monthly", interval: 1, startDate: "2026-11-10" }, mode: "confirm" },
      "2026-11-01",
      { backfill: false },
    );
    await processDueRecurring(settings, "2026-12-20");
    expect((await listTransactions({ recurringId: id }, { limit: 10 })).items).toHaveLength(0);
    expect((await waitingForConfirmation("2026-12-20")).map((w) => w.nextDate)).toEqual(["2026-11-10"]);

    await resolveOccurrence(id, "2026-11-10", settings, { type: "confirm", amount: 4_350_00 });
    await resolveOccurrence(id, "2026-11-10", settings, { type: "confirm" }); // double tap: ignored
    await resolveOccurrence(id, "2026-12-10", settings, { type: "skip" });
    const { items } = await listTransactions({ recurringId: id }, { limit: 10 });
    expect(items.map((t) => [t.date, t.amount])).toEqual([["2026-11-10", 4_350_00]]);
    expect(await waitingForConfirmation("2026-12-20")).toHaveLength(0);
  });

  it("pauses with a reason instead of losing an occurrence it can't post", async () => {
    const id = await createRecurring(
      { kind: "expense", accountId: "000000000000000000000000", amount: 100_00, schedule: { freq: "weekly", interval: 1, startDate: "2026-12-01" }, mode: "auto" },
      "2026-11-30",
      { backfill: false },
    );
    await processDueRecurring(settings, "2026-12-07");
    const item = await getRecurring(id);
    expect(item?.paused).toBe(true);
    expect(item?.nextDate).toBe("2026-12-01");
  });
});

describe("imports", () => {
  it("recognises rows already imported, and undo removes the whole batch", async () => {
    const bank = await createAccount({ ...base, name: "Import bank", type: "bank", currency: "LKR", openingBalance: 0 });
    const rows = [
      { date: "2026-11-02", description: "Coffee", amount: -500_00 },
      { date: "2026-11-02", description: "Coffee", amount: -500_00 },
      { date: "2026-11-03", description: "Salary", amount: 90_000_00 },
    ];
    const fps = fingerprints(bank, rows);
    expect(new Set(fps).size).toBe(3); // two identical coffees stay distinct
    const batch = await createBatch({ accountId: bank, fileName: "nov.csv" });
    for (const [i, r] of rows.entries()) {
      await createTransaction(
        { kind: r.amount < 0 ? "expense" : "income", date: r.date, accountId: bank, amount: Math.abs(r.amount), payee: r.description },
        settings,
        "import",
        { importBatchId: batch, importFingerprint: fps[i] },
      );
    }
    // The same file again (plus one new row) is recognised.
    const again = fingerprints(bank, [...rows, { date: "2026-11-05", description: "Rent", amount: -40_000_00 }]);
    const seen = await existingFingerprints(again);
    expect(again.filter((f) => seen.has(f))).toHaveLength(3);
    expect(seen.has(again[3])).toBe(false);

    expect(await undoBatch(batch)).toBe(3);
    expect((await listTransactions({ accountId: bank }, { limit: 10 })).items).toHaveLength(0);
  });
});

describe("budgets", () => {
  it("tracks spending against a monthly budget with rollover", async () => {
    const bank = await createAccount({ ...base, name: "Budget bank", type: "bank", currency: "LKR", openingBalance: 500_000_00 });
    const dining = (await listCategories()).find((c) => c.name.startsWith("Eating") || c.name.startsWith("Dining"))!;
    await upsertBudget({ categoryId: dining.id, amount: 20_000_00, rollover: true }, "2026-11");
    await createTransaction({ kind: "expense", date: "2026-11-10", accountId: bank, amount: 15_000_00, categoryId: dining.id }, settings);
    await createTransaction({ kind: "expense", date: "2026-12-03", accountId: bank, amount: 18_000_00, categoryId: dining.id }, settings);
    const { rows } = await budgetOverview("2026-12");
    const row = rows.find((r) => r.budget.categoryId === dining.id)!;
    expect(row.status.carried).toBe(5_000_00);
    expect(row.status.available).toBe(25_000_00);
    expect(row.status.left).toBe(7_000_00);
    expect(row.status.level).toBe("calm");
  });
});
