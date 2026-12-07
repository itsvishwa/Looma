"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireOwner } from "@/lib/server/auth";
import { categoryExists } from "@/lib/server/categories";
import { createRule, deleteRule, listRules, moveRule, updateRule, type RuleInput } from "@/lib/server/rules";
import { deleteBudget, upsertBudget } from "@/lib/server/budgets";
import { setCategories, uncategorised } from "@/lib/server/transactions";
import { applyRules, patternError } from "@/lib/domain/rules";
import { todayIn } from "@/lib/domain/dates";
import { parseAmount } from "@/lib/money";
import type { FormState } from "./auth";

// ——— Rules ———

const ruleSchema = z.object({
  pattern: z.string().trim().min(1, "Type the words to look for.").max(120),
  match: z.enum(["contains", "starts", "equals", "regex"]),
  kind: z.enum(["any", "expense", "income"]),
  minAmount: z.string().optional(),
  maxAmount: z.string().optional(),
  categoryId: z.string().optional(),
  renameTo: z.string().trim().max(80).optional(),
});

async function parseRule(form: FormData, baseCurrency: string): Promise<{ input?: RuleInput; error?: string }> {
  const parsed = ruleSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const v = parsed.data;
  const bad = patternError(v.pattern, v.match);
  if (bad) return { error: bad };
  if (!v.categoryId && !v.renameTo) return { error: "Choose a category, a new name, or both." };
  const kind = v.kind === "any" ? undefined : v.kind;
  if (v.categoryId && !(await categoryExists(v.categoryId, kind ?? "expense")) && !(await categoryExists(v.categoryId, "income"))) {
    return { error: "That category doesn't exist anymore." };
  }
  const amt = (s?: string) => (s?.trim() ? parseAmount(s, baseCurrency) : undefined);
  const minAmount = amt(v.minAmount);
  const maxAmount = amt(v.maxAmount);
  if (minAmount === null || maxAmount === null) return { error: "Amounts should be numbers." };
  if (minAmount !== undefined && maxAmount !== undefined && minAmount > maxAmount) return { error: "The smallest amount is bigger than the largest." };
  return {
    input: {
      pattern: v.pattern,
      match: v.match,
      kind,
      minAmount,
      maxAmount,
      categoryId: v.categoryId || undefined,
      renameTo: v.renameTo || undefined,
    },
  };
}

export async function createRuleAction(_prev: FormState, form: FormData): Promise<FormState> {
  const settings = await requireOwner();
  const { input, error } = await parseRule(form, settings.baseCurrency);
  if (!input) return { error };
  await createRule(input);
  revalidatePath("/", "layout");
  return { ok: true, message: "Rule added." };
}

export async function updateRuleAction(id: string, _prev: FormState, form: FormData): Promise<FormState> {
  const settings = await requireOwner();
  const { input, error } = await parseRule(form, settings.baseCurrency);
  if (!input) return { error };
  await updateRule(id, input);
  revalidatePath("/", "layout");
  return { ok: true, message: "Saved." };
}

export async function deleteRuleAction(id: string) {
  await requireOwner();
  await deleteRule(id);
  revalidatePath("/", "layout");
}

export async function moveRuleAction(id: string, dir: -1 | 1) {
  await requireOwner();
  await moveRule(id, dir);
  revalidatePath("/settings/rules");
}

/** Run all rules over past transactions that have no category yet. */
export async function applyRulesToPastAction(): Promise<FormState> {
  await requireOwner();
  const [rules, txs] = await Promise.all([listRules(), uncategorised()]);
  const updates = txs
    .map((t) => {
      const r = applyRules(rules, { text: t.payee ?? "", kind: t.kind === "income" ? "income" : "expense", amount: t.amount });
      return r.categoryId ? { id: t.id, categoryId: r.categoryId, payee: r.payee } : null;
    })
    .filter((u): u is NonNullable<typeof u> => u !== null);
  await setCategories(updates);
  revalidatePath("/", "layout");
  return {
    ok: true,
    message: updates.length === 0 ? "No uncategorised transactions matched." : `Sorted ${updates.length} transaction${updates.length === 1 ? "" : "s"}.`,
  };
}

// ——— Budgets ———

export async function saveBudgetAction(_prev: FormState, form: FormData): Promise<FormState> {
  const settings = await requireOwner();
  const categoryId = String(form.get("categoryId") ?? "");
  if (!(await categoryExists(categoryId, "expense"))) return { error: "Choose a spending category." };
  const amount = parseAmount(String(form.get("amount") ?? ""), settings.baseCurrency);
  if (amount === null || amount <= 0) return { error: "Enter a monthly amount above zero." };
  await upsertBudget({ categoryId, amount, rollover: form.get("rollover") === "on" }, todayIn(settings.timeZone).slice(0, 7));
  revalidatePath("/", "layout");
  return { ok: true, message: "Budget saved." };
}

export async function deleteBudgetAction(id: string) {
  await requireOwner();
  await deleteBudget(id);
  revalidatePath("/", "layout");
}
