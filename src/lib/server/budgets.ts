import "server-only";
import { ObjectId } from "mongodb";
import { getDb } from "./db";
import { spendByCategoryMonth } from "./transactions";
import { budgetStatus, ROLLOVER_MONTHS, shiftMonth, type BudgetStatus } from "@/lib/domain/budget";
import type { Budget } from "@/lib/domain/types";

interface BudgetDoc extends Omit<Budget, "id" | "createdAt"> {
  _id: ObjectId;
  createdAt: Date;
}

async function col() {
  return (await getDb()).collection<BudgetDoc>("budgets");
}

function toBudget(d: BudgetDoc): Budget {
  const { _id, createdAt, ...rest } = d;
  return { ...rest, id: _id.toHexString(), createdAt: createdAt.toISOString() };
}

export async function listBudgets(): Promise<Budget[]> {
  return (await (await col()).find().sort({ createdAt: 1 }).toArray()).map(toBudget);
}

/** One budget per category: setting it again updates the amount and rollover. */
export async function upsertBudget(input: { categoryId: string; amount: number; rollover: boolean }, month: string) {
  await (await col()).updateOne(
    { categoryId: input.categoryId },
    {
      $set: { amount: input.amount, rollover: input.rollover },
      $setOnInsert: { _id: new ObjectId(), startMonth: month, createdAt: new Date() },
    },
    { upsert: true },
  );
}

export async function deleteBudget(id: string) {
  if (!ObjectId.isValid(id)) return;
  await (await col()).deleteOne({ _id: new ObjectId(id) });
}

export interface BudgetRow {
  budget: Budget;
  status: BudgetStatus;
}

/** Every budget's standing in `month`, plus spending in categories without a budget. */
export async function budgetOverview(month: string): Promise<{ rows: BudgetRow[]; unbudgeted: number }> {
  const budgets = await listBudgets();
  const spend = await spendByCategoryMonth(shiftMonth(month, -ROLLOVER_MONTHS), month);
  const rows = budgets.map((b) => ({ budget: b, status: budgetStatus(b, month, spend[b.categoryId] ?? {}) }));
  const budgeted = new Set(budgets.map((b) => b.categoryId));
  const unbudgeted = Object.entries(spend)
    .filter(([cat]) => !budgeted.has(cat))
    .reduce((s, [, months]) => s + (months[month] ?? 0), 0);
  return { rows, unbudgeted };
}
