"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireOwner } from "@/lib/server/auth";
import { addToGoal, createGoal, deleteGoal, updateGoal } from "@/lib/server/goals";
import { listAccounts } from "@/lib/server/accounts";
import { parseAmount } from "@/lib/money";
import { isIsoDate } from "@/lib/domain/dates";
import type { FormState } from "./auth";

const schema = z.object({
  name: z.string().trim().min(1, "Give your goal a name.").max(60),
  icon: z.string().max(8).default("🎯"),
  target: z.string().min(1, "How much do you want to save?"),
  targetDate: z.string().optional(),
  track: z.enum(["accounts", "manual"]),
  saved: z.string().optional(),
});

async function parse(form: FormData, base: string) {
  const parsed = schema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Please check the form." };
  const v = parsed.data;
  const target = parseAmount(v.target, base);
  if (target === null || target <= 0) return { error: "Enter a target above zero." };
  if (v.targetDate && !isIsoDate(v.targetDate)) return { error: "Choose a valid date." };
  let accountIds: string[] = [];
  if (v.track === "accounts") {
    const valid = new Set((await listAccounts()).filter((a) => a.type !== "credit_card" && a.type !== "loan").map((a) => a.id));
    accountIds = form.getAll("accountIds").map(String).filter((id) => valid.has(id));
    if (accountIds.length === 0) return { error: "Pick at least one account, or choose to track it by hand." };
  }
  const saved = v.track === "manual" && v.saved?.trim() ? parseAmount(v.saved, base) : 0;
  if (saved === null || saved < 0) return { error: "Enter how much you've saved so far, or leave it empty." };
  return { input: { name: v.name, icon: v.icon || "🎯", target, targetDate: v.targetDate || undefined, accountIds }, saved };
}

export async function createGoalAction(_prev: FormState, form: FormData): Promise<FormState> {
  const settings = await requireOwner();
  const res = await parse(form, settings.baseCurrency);
  if (!res.input) return { error: res.error };
  await createGoal({ ...res.input, saved: res.saved });
  revalidatePath("/", "layout");
  redirect("/plan?saved=1#goals");
}

export async function updateGoalAction(id: string, _prev: FormState, form: FormData): Promise<FormState> {
  const settings = await requireOwner();
  const res = await parse(form, settings.baseCurrency);
  if (!res.input) return { error: res.error };
  await updateGoal(id, { ...res.input, ...(res.input.accountIds.length === 0 ? { saved: res.saved } : {}) });
  revalidatePath("/", "layout");
  redirect("/plan?saved=1#goals");
}

export async function addToGoalAction(id: string, _prev: FormState, form: FormData): Promise<FormState> {
  const settings = await requireOwner();
  const amount = parseAmount(String(form.get("amount") ?? ""), settings.baseCurrency);
  if (amount === null || amount === 0) return { error: "Enter an amount." };
  await addToGoal(id, form.get("intent") === "remove" ? -Math.abs(amount) : Math.abs(amount));
  revalidatePath("/plan");
  return { ok: true, message: form.get("intent") === "remove" ? "Taken out." : "Added. 🌱" };
}

export async function deleteGoalAction(id: string) {
  await requireOwner();
  await deleteGoal(id);
  revalidatePath("/", "layout");
  redirect("/plan#goals");
}
